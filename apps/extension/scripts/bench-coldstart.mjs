/**
 * Cold-start grid timeline probe (diagnostic):
 *  S1 mirror present (steady state reload)
 *  S2 mirror absent (IDB/chrome.storage only)
 *  S3 mirror stale-empty (folders+active present, cards: [])
 *  S4 mirror present + chrome.storage.local.get delayed 2500ms
 * Records a timestamped state timeline (cells in ANY slide, cells in the
 * current slide, CTA presence, pill count) from navigation commit, with NO
 * folder switch. The device symptom is: cells stay 0 in the current slide
 * indefinitely until a folder switch remounts it.
 * Run: bun run build && node scripts/bench-coldstart.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildInteractionSeed, launchExtension } from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const RECORDER = `
(() => {
  const rec = (window.__ktabCold = { events: [], t0: performance.now() });
  const sample = () => {
    const slides = [...document.querySelectorAll("[data-folder-pager-neighbor]")];
    const current = document.querySelector("[data-unified-search]") ? null : null;
    const allCells = document.querySelectorAll("[data-marquee-id]").length;
    // Current slide = the pager slide WITHOUT data-folder-pager-neighbor.
    const stage = document.querySelector("[data-folder-pager-stage]");
    let currentCells = null;
    if (stage) {
      const slideEls = [...stage.querySelectorAll(":scope [data-marquee-id]")];
      const holder = slideEls[0]?.closest("[data-folder-pager-neighbor]");
      currentCells = holder ? slideEls.filter((el) => !el.closest("[data-folder-pager-neighbor]")).length
        : slideEls.length;
    }
    const cta = [...document.querySelectorAll("button")].some((b) => (b.textContent ?? "").includes("Add a link"));
    const pills = document.querySelectorAll("[data-tab-id]").length;
    const key = [allCells, currentCells, cta, pills].join("|");
    const last = rec.events[rec.events.length - 1];
    if (!last || last.key !== key) {
      rec.events.push({ t: Math.round(performance.now() - rec.t0), allCells, currentCells, cta, pills, key });
    }
  };
  const mo = new MutationObserver(sample);
  const begin = () => { mo.observe(document.documentElement, { childList: true, subtree: true }); sample(); };
  if (document.documentElement) begin(); else document.addEventListener("DOMContentLoaded", begin);
  rec.timer = setInterval(sample, 250);
})();
`;

const DELAY_GET = `
(() => {
  const orig = chrome.storage.local.get.bind(chrome.storage.local);
  chrome.storage.local.get = (...args) =>
    new Promise((res, rej) => setTimeout(() => orig(...args).then(res, rej), 2500));
})();
`;

async function seedStorage(page, data) {
	await page.evaluate(
		(d) =>
			new Promise((res, rej) =>
				chrome.storage.local.set({ "perch-setup": JSON.stringify(d) }, () =>
					chrome.runtime.lastError ? rej(chrome.runtime.lastError) : res(),
				),
			),
		data,
	);
}

async function scenario(
	name,
	{ mutateMirror, delayGet = false, mutateSeed } = {},
) {
	const { context, extensionId } = await launchExtension({ headless: true });
	const page = await context.newPage();
	await page.setViewportSize({ width: 412, height: 915 });
	await page.addInitScript(RECORDER);
	if (delayGet) await page.addInitScript(DELAY_GET);
	const session = await context.newCDPSession(page);
	await session.send("Emulation.setDeviceMetricsOverride", {
		width: 412,
		height: 915,
		deviceScaleFactor: 2.6,
		mobile: true,
	});
	await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	await page.goto(`chrome-extension://${extensionId}/newtab.html`, {
		waitUntil: "commit",
	});
	await page.waitForTimeout(1500);
	const seed = buildInteractionSeed();
	mutateSeed?.(seed);
	await seedStorage(page, seed);
	// First load establishes IDB tree + mirror from the seeded legacy envelope.
	await page.reload({ waitUntil: "load" });
	await page
		.waitForFunction(
			() => document.querySelectorAll("[data-marquee-id]").length > 0,
			{ timeout: 15000 },
		)
		.catch(() => {});
	await page.waitForTimeout(800);
	if (mutateMirror) await mutateMirror(page);
	// Cold start under test: fresh navigation, recorder timeline from t0.
	await page.reload({ waitUntil: "commit" });
	await page.waitForTimeout(9000);
	const events = await page
		.evaluate(() => window.__ktabCold?.events)
		.catch(() => null);
	const mirrorInfo = await page
		.evaluate(() => {
			try {
				const raw = localStorage.getItem("setup-snapshot");
				if (!raw) return { present: false };
				const parsed = JSON.parse(raw);
				return {
					present: true,
					folders: parsed.folders?.length,
					cards: parsed.cards?.length,
					activeFolderId: parsed.activeFolderId,
				};
			} catch (e) {
				return { error: String(e) };
			}
		})
		.catch(() => null);
	await page
		.screenshot({ path: path.join(OUT, `coldstart-${label}-${name}.png`) })
		.catch(() => {});
	const firstCells = events?.find((e) => e.currentCells > 0)?.t ?? null;
	const firstCta = events?.find((e) => e.cta)?.t ?? null;
	const wipedAt =
		events?.find(
			(e, i) =>
				e.currentCells === 0 &&
				events.slice(0, i).some((p) => p.currentCells > 0),
		)?.t ?? null;
	const final = events?.[events.length - 1] ?? null;
	console.log(
		`[${name}] firstCurrentCellsMs=${firstCells} wipedAtMs=${wipedAt} firstCtaMs=${firstCta} final=${JSON.stringify(final)} mirror=${JSON.stringify(mirrorInfo)}`,
	);
	console.log(`[${name}] events=${JSON.stringify(events)}`);
	await context.close().catch(() => {});
	return { name, events, mirrorInfo, firstCells, firstCta, wipedAt, final };
}

const results = [];
results.push(await scenario("s1-mirror-present"));
results.push(
	await scenario("s2-mirror-absent", {
		mutateMirror: (page) =>
			page.evaluate(() => localStorage.removeItem("setup-snapshot")),
	}),
);
results.push(
	await scenario("s3-mirror-stale-empty-cards", {
		mutateMirror: (page) =>
			page.evaluate(() => {
				const raw = localStorage.getItem("setup-snapshot");
				if (!raw) return;
				const parsed = JSON.parse(raw);
				parsed.cards = [];
				localStorage.setItem("setup-snapshot", JSON.stringify(parsed));
			}),
	}),
);
results.push(await scenario("s4-slow-storage", { delayGet: true }));
// S5: the device shape — after the establishing load the adapter migrates the
// seeded legacy envelope to the COMPACTED form (folders/cards/itemOrder in
// IDB, envelope keeps activeFolderId), and the library contains a real
// folder with id "default" (Home, empty). Hydration must not re-target the
// active folder to it.
results.push(
	await scenario("s5-compacted-envelope-default-folder", {
		mutateSeed: (seed) => {
			seed.state.folders.push({
				id: "default",
				name: "Home",
				order: 0,
				parentId: "folder-1",
			});
			seed.state.itemOrder.default = [];
			seed.state.itemOrder["folder-1"].push("folder:default");
		},
	}),
);

const file = path.join(OUT, `coldstart-${label}.json`);
fs.writeFileSync(file, JSON.stringify({ label, results }, null, 2));
console.log("saved", file);
