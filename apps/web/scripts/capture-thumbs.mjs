/**
 * Captures the page thumbnails used by the start-page showcase.
 *
 * Each site is captured at desktop width, scaled down to the 720x484 card
 * aspect, and encoded as webp. Promotion bars and consent dialogs are hidden
 * first so the card reads as the page itself.
 *
 * Run from apps/web: node scripts/capture-thumbs.mjs [slug]
 * FFMPEG=<path to ffmpeg> overrides the encoder lookup.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { chromium } from "playwright";

const OUT_DIR = path.resolve(
	process.cwd(),
	"apps/web/public/landing/assets/thumbs",
);
fs.mkdirSync(OUT_DIR, { recursive: true });

const SITES = [
	{ slug: "figma", url: "https://www.figma.com/" },
	{
		slug: "slack",
		url: "https://slack.com/",
		consent: /accept all cookies/i,
		strip: /Learn more/,
	},
	{ slug: "linear", url: "https://linear.app/" },
	{ slug: "notion", url: "https://www.notion.so/" },
	{ slug: "raycast", url: "https://www.raycast.com/" },
	{ slug: "github", url: "https://github.com/" },
	{ slug: "loom", url: "https://www.loom.com/", strip: /on Product Hunt/ },
	{
		slug: "spotify",
		url: "https://open.spotify.com/",
		strip: /Preview of Spotify/,
	},
	{ slug: "dropbox", url: "https://www.dropbox.com/", strip: /joins Dropbox/ },
];

const requested = process.argv.slice(2);
const sites = requested.length
	? SITES.filter((site) => requested.includes(site.slug))
	: SITES;

const ffmpeg = resolveFfmpeg();

function resolveFfmpeg() {
	if (process.env.FFMPEG) return process.env.FFMPEG;
	const winget = path.join(
		process.env.LOCALAPPDATA ?? "",
		"Microsoft/WinGet/Packages",
	);
	try {
		const packages = fs
			.readdirSync(winget)
			.filter((entry) => entry.startsWith("Gyan.FFmpeg"));
		for (const entry of packages) {
			const root = path.join(winget, entry);
			const build = fs
				.readdirSync(root)
				.find((dir) => dir.startsWith("ffmpeg"));
			if (!build) continue;
			const binary = path.join(root, build, "bin", "ffmpeg.exe");
			if (fs.existsSync(binary)) return binary;
		}
	} catch {
		// Falls through to PATH.
	}
	return "ffmpeg";
}

const browser = await chromium.launch();

try {
	const context = await browser.newContext({
		viewport: { width: 1440, height: 968 },
		deviceScaleFactor: 1,
		colorScheme: "dark",
		locale: "en-US",
	});

	for (const site of sites) {
		const page = await context.newPage();
		try {
			await page.goto(site.url, {
				waitUntil: "domcontentloaded",
				timeout: 45_000,
			});
			await page.waitForTimeout(5000);
			if (site.consent) {
				await page
					.getByRole("button", { name: site.consent })
					.click({ timeout: 3000 })
					.catch(() => {});
			}
			if (site.strip) {
				await page.evaluate((source) => {
					const pattern = new RegExp(source, "i");
					const bars = [
						...document.body.querySelectorAll("div,section,aside"),
					].filter((element) => {
						const box = element.getBoundingClientRect();
						return (
							box.width > 0.9 * innerWidth &&
							box.height > 20 &&
							box.height < 120 &&
							box.top < 120 &&
							pattern.test(element.textContent ?? "")
						);
					});
					bars
						.sort(
							(a, b) =>
								a.querySelectorAll("*").length - b.querySelectorAll("*").length,
						)[0]
						?.style.setProperty("display", "none");
				}, site.strip.source);
			}
			// Park the pointer on the margin so no control keeps a hover state.
			await page.mouse.move(1430, 700);
			await page.waitForTimeout(700);

			const png = path.join(OUT_DIR, `${site.slug}.tmp.png`);
			const webp = path.join(OUT_DIR, `${site.slug}.webp`);
			await page.screenshot({ path: png, scale: "css" });
			execFileSync(
				ffmpeg,
				[
					"-y",
					"-i",
					png,
					"-vf",
					"scale=720:484:flags=lanczos",
					"-c:v",
					"libwebp",
					"-quality",
					"84",
					webp,
				],
				{ stdio: "ignore" },
			);
			fs.unlinkSync(png);
			console.log(`Captured ${site.slug}`);
		} catch (error) {
			console.error(`Failed ${site.slug}: ${error.message}`);
		} finally {
			await page.close();
		}
	}

	await context.close();
} finally {
	await browser.close();
}
