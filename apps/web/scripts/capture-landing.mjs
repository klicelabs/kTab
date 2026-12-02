import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const url = process.argv[2] || "http://localhost:3001";
const outDir = process.argv[3] || path.resolve(process.cwd(), ".capture-out");

fs.mkdirSync(outDir, { recursive: true });

const viewports = [
	{ name: "desktop-1440", width: 1440, height: 900 },
	{ name: "mobile-390", width: 390, height: 844 },
];

const themes = ["light", "dark"];

const browser = await chromium.launch();

try {
	for (const theme of themes) {
		for (const vp of viewports) {
			const context = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				colorScheme: theme,
				deviceScaleFactor: 2,
			});
			const page = await context.newPage();
			const errors = [];
			page.on("pageerror", (err) => errors.push(err.message));
			page.on("console", (msg) => {
				if (msg.type() === "error") errors.push(msg.text());
			});

			await page.goto(url, { waitUntil: "load", timeout: 30000 });
			await page.evaluate(async (t) => {
				localStorage.setItem("theme", t);
				document.documentElement.classList.remove("light", "dark");
				document.documentElement.classList.add(t);
				document.documentElement.style.colorScheme = t;
				if (document.fonts) await document.fonts.ready;
				const imgs = Array.from(document.querySelectorAll("img"));
				await Promise.all(
					imgs.map((img) =>
						img.complete
							? Promise.resolve()
							: new Promise((res) => {
									img.addEventListener("load", res, { once: true });
									img.addEventListener("error", res, { once: true });
									setTimeout(res, 3000);
								}),
					),
				);
			}, theme);
			await page.waitForTimeout(400);

			// Above-the-fold capture
			await page.screenshot({
				path: path.join(outDir, `${vp.name}-${theme}-hero.png`),
				fullPage: false,
			});

			// Full-page capture
			await page.screenshot({
				path: path.join(outDir, `${vp.name}-${theme}-full.png`),
				fullPage: true,
			});

			// Check horizontal overflow
			const overflow = await page.evaluate(() => ({
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			}));

			console.log(
				JSON.stringify({
					vp: vp.name,
					theme,
					overflow: overflow.scrollWidth > overflow.clientWidth,
					scrollWidth: overflow.scrollWidth,
					clientWidth: overflow.clientWidth,
					errors,
				}),
			);

			await context.close();
		}
	}
} finally {
	await browser.close();
}
