/**
 * Icon resolution surface probe (diagnostic), run BEFORE and AFTER the fix.
 * Seeds the same four domains as bookmarks (grid, icon mode) and quick
 * links, then reports per surface: data-icon-source + rendered img src
 * (host only) + letter fallback presence.
 * Scenarios: macosicons disabled (default) / enabled without key
 * (iTunes official App Store artwork rung). A real API key is João's — the macOSicons
 * rung itself is unit-tested with a fake fetcher.
 * Run: bun run build && node scripts/bench-icons.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildInteractionSeed,
	launchExtension,
	openNewtab,
} from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const TARGETS = [
	{
		id: "gmail",
		label: "Gmail",
		url: "https://mail.google.com/mail/u/0/#inbox",
	},
	{ id: "ytmusic", label: "YouTube Music", url: "https://music.youtube.com/" },
	{ id: "youtube", label: "YouTube", url: "https://www.youtube.com/" },
	{ id: "chatgpt", label: "ChatGPT", url: "https://chatgpt.com/" },
];

function buildSeed() {
	const seed = buildInteractionSeed();
	seed.state.settings.dialLayout = "icon";
	seed.state.settings.quickLinks = {
		enabled: true,
		items: TARGETS.map((t) => ({
			id: `ql-${t.id}`,
			label: t.label,
			url: t.url,
		})),
	};
	// First four cards of folder-1 become the same four destinations.
	seed.state.cards = [
		...TARGETS.map((t, i) => ({
			id: `target-${t.id}`,
			folderId: "folder-1",
			title: t.label,
			url: t.url,
			favicon: null,
			thumbId: null,
			order: i,
			titleSource: null,
			origin: "local",
			capturedAt: null,
		})),
		...seed.state.cards,
	];
	const order = seed.state.itemOrder["folder-1"];
	seed.state.itemOrder["folder-1"] = [
		...TARGETS.map((t) => `card:target-${t.id}`),
		...order,
	];
	return seed;
}

const SURFACE_EXPR = `(() => {
  const hostOf = (src) => {
    if (!src) return null;
    try { const u = new URL(src); return u.host + u.pathname.slice(0, 48); } catch { return src.slice(0, 48); }
  };
  const describe = (tile) => {
    const app = tile.querySelector(".icon-app-tile");
    const img = app?.querySelector("img");
    const letter = app?.querySelector(".icon-fallback-letter");
    const svg = app?.querySelector("svg");
    return {
      source: app?.getAttribute("data-icon-source") ?? null,
      img: img ? hostOf(img.getAttribute("src")) : null,
      letter: letter?.getAttribute("data-letter") ?? null,
      hasSvg: Boolean(svg),
    };
  };
  const quick = {};
  for (const chip of document.querySelectorAll("[data-quick-link-id]")) {
    quick[chip.getAttribute("data-quick-link-id")] = describe(chip);
  }
  const grid = {};
  for (const id of ["target-gmail", "target-ytmusic", "target-youtube", "target-chatgpt"]) {
    const cell = document.querySelector('[data-marquee-id="' + id + '"]');
    if (cell) grid[id] = describe(cell);
  }
  return { quick, grid };
})()`;

async function scenario(name, { enableNoKey = false } = {}) {
	const { context, extensionId } = await launchExtension({ headless: true });
	const page = await openNewtab(context, extensionId, { seed: buildSeed() });
	await page.setViewportSize({ width: 412, height: 915 });
	const session = await context.newCDPSession(page);
	await session.send("Emulation.setDeviceMetricsOverride", {
		width: 412,
		height: 915,
		deviceScaleFactor: 2.6,
		mobile: true,
	});
	if (enableNoKey) {
		await page.evaluate(() =>
			chrome.storage.local.set({
				"ktab-macosicons-settings": { enabled: true, apiKey: "" },
			}),
		);
		await page.reload({ waitUntil: "load" });
	}
	// Poll until every tile carries a resolved source, or 35s elapse.
	let state = null;
	const deadline = Date.now() + 35000;
	while (Date.now() < deadline) {
		await page.waitForTimeout(1500);
		state = await page.evaluate(SURFACE_EXPR).catch(() => null);
		if (!state) continue;
		const all = [...Object.values(state.quick), ...Object.values(state.grid)];
		if (all.length >= 8 && all.every((t) => t.source)) break;
	}
	await page
		.screenshot({ path: path.join(OUT, `icons-${label}-${name}.png`) })
		.catch(() => {});
	console.log(`[${name}]`, JSON.stringify(state, null, 1));
	await context.close().catch(() => {});
	return { name, state };
}

const results = [];
results.push(await scenario("disabled"));
results.push(await scenario("enabled-nokey", { enableNoKey: true }));
const file = path.join(OUT, `icons-${label}.json`);
fs.writeFileSync(file, JSON.stringify({ label, results }, null, 2));
console.log("saved", file);
