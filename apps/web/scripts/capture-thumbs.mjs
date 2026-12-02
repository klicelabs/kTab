import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const outDir = path.resolve(
	process.cwd(),
	"apps/web/public/landing/assets/thumbs",
);
fs.mkdirSync(outDir, { recursive: true });

const SITES = [
	{ slug: "apple", url: "https://www.apple.com/macbook-pro/" },
	{ slug: "stripe", url: "https://stripe.com" },
	{ slug: "bun", url: "https://bun.sh" },
	{ slug: "vite", url: "https://vite.dev" },
];

const browser = await chromium.launch();

try {
	const context = await browser.newContext({
		viewport: { width: 1280, height: 860 },
		deviceScaleFactor: 1,
		colorScheme: "dark",
	});

	for (const site of SITES) {
		const page = await context.newPage();
		try {
			await page.goto(site.url, {
				waitUntil: "domcontentloaded",
				timeout: 15000,
			});
			await page.waitForTimeout(2000);
			const tmpPng = path.join(outDir, `${site.slug}.tmp.png`);
			const outWebp = path.join(outDir, `${site.slug}.webp`);
			await page.screenshot({ path: tmpPng, type: "png" });
			execFileSync(
				"ffmpeg",
				[
					"-y",
					"-i",
					tmpPng,
					"-vf",
					"scale=720:-1:flags=lanczos",
					"-c:v",
					"libwebp",
					"-quality",
					"88",
					outWebp,
				],
				{ stdio: "ignore" },
			);
			fs.unlinkSync(tmpPng);
			console.log(`Captured ${site.slug}`);
		} catch (err) {
			console.error(`Failed ${site.slug}: ${err.message}`);
		} finally {
			await page.close();
		}
	}
	await context.close();
} finally {
	await browser.close();
}
