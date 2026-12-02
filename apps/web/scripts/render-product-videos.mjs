/**
 * Renders the landing's product clips from source.
 *
 * Each scene at /product-video/[scene] is a pure function of time. This script
 * freezes it frame by frame at 2x, then encodes H.264 mp4s plus webp posters
 * into public/landing/video. The scenes are built to loop, so the last frame
 * leads back into the first one.
 *
 * Run with the dev server on :3001:
 *   bun run videos            # every scene
 *   bun run videos save       # one scene
 *
 * FFMPEG=<path to ffmpeg> overrides the encoder lookup.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { chromium } from "playwright";

const FPS = 30;
const BASE_URL = process.env.BASE_URL ?? "http://localhost:3001";
const OUT_DIR = path.resolve("public/landing/video");
const FRAME_DIR = path.resolve(".video-frames");

const SCENES = [
	{ id: "switcher", duration: 6, width: 640, height: 400, poster: 1.05 },
	{ id: "save", duration: 3.8, width: 400, height: 460, poster: 1.9 },
];

const requested = process.argv.slice(2);
const scenes = requested.length
	? SCENES.filter((scene) => requested.includes(scene.id))
	: SCENES;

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

for (const scene of scenes) {
	const frameDir = path.join(FRAME_DIR, scene.id);
	fs.rmSync(frameDir, { recursive: true, force: true });
	fs.mkdirSync(frameDir, { recursive: true });

	const context = await browser.newContext({
		viewport: { width: scene.width, height: scene.height },
		deviceScaleFactor: 2,
	});
	const page = await context.newPage();
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});

	await page.goto(`${BASE_URL}/product-video/${scene.id}`, {
		waitUntil: "networkidle",
	});
	await page.waitForFunction(() => window.__sceneReady === true, null, {
		timeout: 20_000,
	});
	await page.evaluate(() => document.fonts.ready);

	const frames = Math.round(scene.duration * FPS);
	for (let index = 0; index < frames; index += 1) {
		await page.evaluate((time) => window.__seek(time), index / FPS);
		await page.evaluate(
			() =>
				new Promise((resolve) => {
					requestAnimationFrame(() => requestAnimationFrame(resolve));
				}),
		);
		await page.screenshot({
			path: path.join(frameDir, `${String(index).padStart(4, "0")}.png`),
		});
	}

	await context.close();
	if (errors.length) {
		console.error(`${scene.id}: rendering errors\n${errors.join("\n")}`);
		process.exitCode = 1;
	}

	fs.mkdirSync(OUT_DIR, { recursive: true });
	const mp4 = path.join(OUT_DIR, `${scene.id}.mp4`);
	execFileSync(
		ffmpeg,
		[
			"-y",
			"-loglevel",
			"error",
			"-framerate",
			String(FPS),
			"-i",
			path.join(frameDir, "%04d.png"),
			"-c:v",
			"libx264",
			"-preset",
			"slow",
			"-crf",
			"24",
			"-pix_fmt",
			"yuv420p",
			"-movflags",
			"+faststart",
			"-an",
			mp4,
		],
		{ stdio: "inherit" },
	);

	// The poster is the frame that best tells the story, not the first one.
	const posterFrame = path.join(
		frameDir,
		`${String(Math.round(scene.poster * FPS)).padStart(4, "0")}.png`,
	);
	const poster = path.join(OUT_DIR, `${scene.id}.webp`);
	execFileSync(
		ffmpeg,
		[
			"-y",
			"-loglevel",
			"error",
			"-i",
			posterFrame,
			"-c:v",
			"libwebp",
			"-quality",
			"82",
			"-frames:v",
			"1",
			poster,
		],
		{ stdio: "inherit" },
	);

	const size = (file) =>
		`${(fs.statSync(file).size / 1024 / 1024).toFixed(2)} MB`;
	console.log(
		`${scene.id}: ${frames} frames -> ${size(mp4)} mp4, ${size(poster)} poster`,
	);
}

await browser.close();
