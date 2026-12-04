/**
 * Product-parity capture harness.
 *
 * Loads the built MV3 extension in real Chromium, seeds a deterministic Home
 * and captures screenshots + computed styles for the four shared product
 * surfaces (card tile, folder tile, search field, toolbar pill).
 *
 * Run: node scripts/capture-product-parity.mjs before|after
 * Output: scripts/results/parity-<label>/ (gitignored, regenerable).
 *
 * Diagnostic harness only — not part of `bun test --isolate scripts/`.
 */
import fs from "node:fs";
import path from "node:path";
import { buildSeed, launchExtension } from "./bench-lib.mjs";

const label = process.argv[2] ?? "before";
if (!["before", "after"].includes(label)) {
	throw new Error(
		"usage: node scripts/capture-product-parity.mjs before|after",
	);
}
const out = path.resolve(`./scripts/results/parity-${label}`);
fs.mkdirSync(out, { recursive: true });

const VIEWPORTS = [
	{ name: "desktop", width: 1440, height: 900 },
	{ name: "mobile", width: 390, height: 844 },
];
const VARIANTS = ["discreet", "soft", "rounded"].flatMap((cornerScale) =>
	["light", "dark"].flatMap((colorScheme) =>
		["card", "icon"].map((dialLayout) => ({
			name: `${dialLayout}-${colorScheme}-${cornerScale}`,
			dialLayout,
			colorScheme,
			cornerScale,
			appearanceMode: "liquid",
		})),
	),
);

const MEASURED = {
	cardTile: ".dial-card",
	cardFooter: ".card-footer",
	cardThumb: ".thumb",
	folderTile: ".dial-card:has(button[data-local-context-menu])",
	iconFolderTile: ".icon-folder-tile",
	searchField: ".ktab-search-field",
	searchLauncher: ".ktab-search-launcher",
	toolbarPill: "[data-tab-id]",
	toolbarShell: "[data-speed-dial-navigation] [data-glass-role='toolbar']",
};
const PROPS = [
	"borderRadius",
	"cornerShape",
	"backgroundColor",
	"backdropFilter",
	"padding",
	"gap",
	"height",
	"fontSize",
	"boxShadow",
	"borderWidth",
];

function seedFor(variant) {
	const seed = buildSeed({ folders: 3, cardsPerFolder: 8 });
	seed.state.settings.dialLayout = variant.dialLayout;
	seed.state.settings.colorScheme = variant.colorScheme;
	seed.state.settings.appearanceMode = variant.appearanceMode;
	seed.state.settings.cornerScale = variant.cornerScale;
	seed.state.settings.iconShowLabel = true;
	seed.state.settings.showTitle = true;
	seed.state.settings.search.quickAccessEnabled = true;
	seed.state.settings.greeting.enabled = false;
	return seed;
}

async function preSeed(context, seed) {
	let [worker] = context.serviceWorkers();
	if (!worker)
		worker = await context.waitForEvent("serviceworker", { timeout: 15000 });
	await worker.evaluate((data) => {
		return new Promise((resolve, reject) => {
			chrome.storage.local.set({ "perch-setup": JSON.stringify(data) }, () =>
				chrome.runtime.lastError ? reject(chrome.runtime.lastError) : resolve(),
			);
		});
	}, seed);
}

async function measure(page) {
	return page.evaluate(
		({ measured, props }) => {
			const read = (element) => {
				const style = getComputedStyle(element);
				const result = {};
				for (const property of props) result[property] = style[property];
				const rect = element.getBoundingClientRect();
				result.width = Math.round(rect.width * 100) / 100;
				result.heightPx = Math.round(rect.height * 100) / 100;
				// Integer crop box so the parity comparison can diff only the surface,
				// ignoring live regions of the page (clock, weather, market data).
				result.box = {
					x: Math.floor(rect.left),
					y: Math.floor(rect.top),
					width: Math.ceil(rect.right) - Math.floor(rect.left),
					height: Math.ceil(rect.bottom) - Math.floor(rect.top),
				};
				return result;
			};
			const output = {};
			for (const [name, selector] of Object.entries(measured)) {
				const element = document.querySelector(selector);
				output[name] = element ? read(element) : null;
			}
			return output;
		},
		{ measured: MEASURED, props: PROPS },
	);
}

const report = { label, capturedAt: new Date().toISOString(), variants: {} };
const { context, extensionId } = await launchExtension();
try {
	for (const variant of VARIANTS) {
		await preSeed(context, seedFor(variant));
		const entry = {};
		for (const viewport of VIEWPORTS) {
			const page = await context.newPage();
			await page.setViewportSize({
				width: viewport.width,
				height: viewport.height,
			});
			await page.goto(`chrome-extension://${extensionId}/newtab.html`, {
				waitUntil: "load",
			});
			await page.waitForSelector(".dial-card", { timeout: 20000 });
			await page.waitForTimeout(900);
			await page.screenshot({
				path: path.join(out, `${variant.name}-${viewport.name}.png`),
			});
			const base = await measure(page);
			entry[viewport.name] = { base, hover: null, focus: null };
			const hoverTarget = page.locator(".dial-card").first();
			await hoverTarget.hover({ force: true }).catch(() => {});
			await page.waitForTimeout(250);
			entry[viewport.name].hover = await measure(page);
			await hoverTarget.focus().catch(() => {});
			await page.waitForTimeout(250);
			entry[viewport.name].focus = await measure(page);
			await page.close();
		}
		report.variants[variant.name] = entry;
	}
} finally {
	await context.close();
}
fs.writeFileSync(
	path.join(out, "measurements.json"),
	`${JSON.stringify(report, null, 2)}\n`,
);
console.log(
	`Captured ${Object.keys(report.variants).length} variants to ${out}`,
);
