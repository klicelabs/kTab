/**
 * Product-parity comparison: computed styles plus a pixel diff of each shared
 * surface, cropped to its own box so live widgets never pollute the result.
 *
 * Run: node scripts/compare-product-parity.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve("./scripts/results");
// Card tiles resolve their favicon asynchronously, so two captures of the
// *same* build already differ inside the artwork (letter fallback vs generic
// globe vs none). Their geometry and every computed style still participate in
// the measurement diff above; only the pixel pass skips the artwork.
const PIXEL_EXCLUDED = new Set(["cardTile", "cardThumb"]);
const readJson = (label) =>
	JSON.parse(
		fs.readFileSync(
			path.join(root, `parity-${label}`, "measurements.json"),
			"utf8",
		),
	);

const left = process.argv[2] ?? "before";
const right = process.argv[3] ?? "after";
const before = readJson(left);
const after = readJson(right);

const diffs = [];
function walk(a, b, trail) {
	if (a === b) return;
	if (
		typeof a !== "object" ||
		typeof b !== "object" ||
		a === null ||
		b === null
	) {
		diffs.push({ path: trail, before: a, after: b });
		return;
	}
	for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
		walk(a[key], b[key], `${trail}.${key}`);
	}
}
walk(before.variants, after.variants, "variants");

const crops = [];
const files = new Set();
for (const [variant, views] of Object.entries(before.variants)) {
	for (const [viewport, states] of Object.entries(views)) {
		for (const [state, measured] of Object.entries(states)) {
			if (!measured) continue;
			for (const [surface, value] of Object.entries(measured)) {
				const afterBox =
					after.variants[variant]?.[viewport]?.[state]?.[surface]?.box;
				if (!value?.box || !afterBox) continue;
				if (PIXEL_EXCLUDED.has(surface)) continue;
				const file = `${variant}-${viewport}.png`;
				files.add(file);
				crops.push({ file, surface, state, box: value.box, afterBox });
			}
		}
	}
}

const png = (label, file) =>
	`data:image/png;base64,${fs.readFileSync(path.join(root, `parity-${label}`, file)).toString("base64")}`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<canvas id='c'></canvas>");
const results = await page.evaluate(
	async ({ crops, images }) => {
		const load = (src) =>
			new Promise((resolve, reject) => {
				const image = new Image();
				image.onload = () => resolve(image);
				image.onerror = reject;
				image.src = src;
			});
		const decoded = new Map();
		for (const [file, pair] of Object.entries(images)) {
			decoded.set(
				file,
				await Promise.all([load(pair.before), load(pair.after)]),
			);
		}
		const canvas = document.getElementById("c");
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		const output = [];
		for (const crop of crops) {
			const [a, b] = decoded.get(crop.file);
			const width = Math.min(crop.box.width, crop.afterBox.width);
			const height = Math.min(crop.box.height, crop.afterBox.height);
			canvas.width = Math.max(1, width);
			canvas.height = Math.max(1, height);
			let changed = 1;
			let maxDelta = 999;
			if (width > 0 && height > 0) {
				ctx.clearRect(0, 0, width, height);
				ctx.drawImage(
					a,
					crop.box.x,
					crop.box.y,
					width,
					height,
					0,
					0,
					width,
					height,
				);
				const da = ctx.getImageData(0, 0, width, height).data;
				ctx.clearRect(0, 0, width, height);
				ctx.drawImage(
					b,
					crop.afterBox.x,
					crop.afterBox.y,
					width,
					height,
					0,
					0,
					width,
					height,
				);
				const db = ctx.getImageData(0, 0, width, height).data;
				changed = 0;
				maxDelta = 0;
				for (let i = 0; i < da.length; i += 4) {
					const sum =
						Math.abs(da[i] - db[i]) +
						Math.abs(da[i + 1] - db[i + 1]) +
						Math.abs(da[i + 2] - db[i + 2]) +
						Math.abs(da[i + 3] - db[i + 3]);
					if (sum === 0) continue;
					changed += 1;
					if (sum > maxDelta) maxDelta = sum;
				}
			}
			if (changed > 0) {
				output.push({
					file: crop.file,
					surface: crop.surface,
					state: crop.state,
					changed,
					maxDelta,
				});
			}
		}
		return output;
	},
	{
		crops,
		images: Object.fromEntries(
			[...files].map((file) => [
				file,
				{ before: png("before", file), after: png("after", file) },
			]),
		),
	},
);
await browser.close();

for (const diff of results) {
	console.log(
		`  pixel diff ${diff.file} ${diff.surface} ${diff.state}: ${diff.changed}px maxDelta=${diff.maxDelta}`,
	);
}
console.log(
	`variants: ${Object.keys(before.variants).length} / ${Object.keys(after.variants).length}`,
);
console.log(`surface crops compared: ${crops.length}`);
console.log(`style/layout diffs: ${diffs.length}`);
for (const d of diffs.slice(0, 20)) {
	console.log(
		`  ${d.path}: ${JSON.stringify(d.before)} -> ${JSON.stringify(d.after)}`,
	);
}
console.log(`pixel diffs: ${results.length}`);
process.exit(diffs.length + results.length === 0 ? 0 : 1);
