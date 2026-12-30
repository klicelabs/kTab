/**
 * E2E (round-2 addition): bulk refresh against REAL public sites.
 *
 * Round 1 passed with local solid-color fixtures (instant loads, no
 * redirects) while real Chrome failed. This harness seeds 22 real URLs —
 * http->https upgrades, apex<->www, heavy/SPA pages, slow loads — and
 * bulk-refreshes them in headful Chromium with NO background-rendering
 * overrides and ZERO manual focus/tab clicks, asserting:
 *
 *   - every item is accounted for: thumb landed in storage, or a per-item
 *     error in the terminal progress after retries (never silent)
 *   - exactly 1 capture window and 1 lane tab serve the whole batch
 *   - every captureVisibleTab ran with its window focused and the lane
 *     tab active (SW API trace), matching "[refresh] capture-ready" logs
 *   - auto-capture lands on a real visited thumb-less site afterwards
 *
 * Run: cd apps/extension && node scripts/verify-thumbnail-realsites-e2e.mjs
 * Requires network access to the seeded public sites. Read-only diagnostic
 * harness: throwaway profile; built-manifest patch restored on exit.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

// bench-lib always adds --disable-features=CalculateNativeWinOcclusion,
// which masks the exact real-Chrome condition that broke round 1, so this
// harness launches Chromium itself (same pattern as the lane e2e).
const OUTPUT_DIR = path.resolve("./.output/chrome-mv3");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const manifestPath = path.join(OUTPUT_DIR, "manifest.json");
const originalManifest = fs.readFileSync(manifestPath, "utf8");
{
	const m = JSON.parse(originalManifest);
	m.host_permissions = [
		...new Set([
			...(m.host_permissions ?? []),
			...(m.optional_host_permissions ?? []),
		]),
	];
	m.optional_host_permissions = [];
	fs.writeFileSync(manifestPath, JSON.stringify(m));
}

const REAL_URLS = [
	"http://example.com/",
	"https://example.com/",
	"https://www.example.com/",
	"http://www.example.com/",
	"http://neverssl.com/",
	"https://en.wikipedia.org/wiki/Calculator",
	"https://en.wikipedia.org/wiki/Browser_extension",
	"https://developer.mozilla.org/en-US/docs/Web",
	"https://github.com/",
	"https://news.ycombinator.com/",
	"https://www.wikipedia.org/",
	"https://openlibrary.org/",
	"https://www.gutenberg.org/",
	"https://archive.org/",
	"https://www.python.org/",
	"https://www.mozilla.org/en-US/firefox/",
	"https://duckduckgo.com/",
	"https://www.bbc.com/",
	"https://www.w3.org/",
	"https://www.ietf.org/",
	"https://www.kernel.org/",
	"https://www.rfc-editor.org/",
];
const AUTO_URL = "https://www.iana.org/domains/root/db";

function seedState() {
	const cards = [];
	const itemOrder = { __root__: ["folder:default"], default: [] };
	const push = (id, url, order) => {
		cards.push({
			id,
			folderId: "default",
			title: url,
			url,
			favicon: null,
			thumbId: null,
			order,
			titleSource: null,
			origin: "local",
			capturedAt: null,
		});
		itemOrder.default.push(`card:${id}`);
	};
	REAL_URLS.forEach((url, i) => {
		push(`real-${i}`, url, i);
	});
	push("card-auto-real", AUTO_URL, REAL_URLS.length);
	return {
		state: {
			folders: [{ id: "default", name: "Home", order: 0, parentId: null }],
			cards,
			activeFolderId: "default",
			itemOrder,
			settings: {
				tileSize: "medium",
				maxColumns: 7,
				showTitle: true,
				showDeleteButton: false,
				openInNewTab: true,
				dialLayout: "card",
				cardAspect: "horizontal",
				iconShowLabel: true,
				defaultTitleSource: null,
				thumbnailCapture: { enabled: true, delayMs: 1200 },
				background: {
					type: "solid",
					color: "#7c9cc4",
					gradientId: null,
					imageId: null,
					customWallpaper: null,
					blur: 0,
					brightness: 100,
					opacity: 100,
					pexelsQuery: "nature",
					pexelsFrequency: "locked",
					pexelsPreviousFrequency: null,
					pexelsLastFetched: null,
					pexelsLastPeriod: null,
					pexelsImageId: null,
				},
				clock: {
					enabled: false,
					format24: true,
					showSeconds: false,
					size: 72,
					timezone: "auto",
				},
				greeting: { enabled: false, name: "", size: 28 },
				search: {
					enabled: false,
					engine: "https://duckduckgo.com/?q=%s",
					placeholder: "",
					iconMode: "search",
					width: 560,
				},
				quickLinks: { enabled: false, items: [] },
				appearanceMode: "flat",
				colorScheme: "dark",
			},
		},
		version: 0,
	};
}

const results = [];
const record = (name, pass, detail) => {
	results.push({ name, pass, detail });
	console.log(
		`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`,
	);
};

const userDataDir = fs.mkdtempSync(
	path.join(os.tmpdir(), "ktab-realsites-e2e-"),
);
const context = await chromium.launchPersistentContext(userDataDir, {
	headless: false,
	channel: "chromium",
	viewport: null,
	args: [
		`--disable-extensions-except=${OUTPUT_DIR}`,
		`--load-extension=${OUTPUT_DIR}`,
		"--no-first-run",
		"--start-maximized",
	],
});
const swConsole = [];
let sw;
try {
	[sw] = context.serviceWorkers();
	if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 60000 });
	const extensionId = new URL(sw.url()).host;
	context.on("serviceworker", (w) => {
		w.on("console", (m) => swConsole.push(m.text()));
	});
	sw.on("console", (m) => swConsole.push(m.text()));

	const observer = await context.newPage();
	await observer.bringToFront().catch(() => {});
	await observer.goto(`chrome-extension://${extensionId}/newtab.html`);
	const seed = seedState();
	await observer.evaluate(
		(s) =>
			new Promise((res, rej) => {
				chrome.storage.local.set({ "perch-setup": JSON.stringify(s) }, () =>
					chrome.runtime.lastError ? rej(chrome.runtime.lastError) : res(),
				);
			}),
		seed,
	);
	await observer.reload({ waitUntil: "load" });
	await observer
		.waitForFunction(
			() => document.querySelectorAll("[data-marquee-id]").length >= 2,
			null,
			{ timeout: 15000 },
		)
		.catch(() => {});

	async function readCards() {
		const fromIdb = await observer
			.evaluate(
				() =>
					new Promise((resolve) => {
						const open = indexedDB.open("perch-db");
						open.onerror = () => resolve(null);
						open.onsuccess = () => {
							const db = open.result;
							try {
								if (!db.objectStoreNames.contains("bookmark-tree")) {
									db.close();
									resolve(null);
									return;
								}
								const rq = db
									.transaction("bookmark-tree", "readonly")
									.objectStore("bookmark-tree")
									.get("current");
								rq.onsuccess = () => {
									const v = rq.result;
									db.close();
									resolve(v && Array.isArray(v.cards) ? v.cards : null);
								};
								rq.onerror = () => {
									db.close();
									resolve(null);
								};
							} catch {
								db.close();
								resolve(null);
							}
						};
					}),
			)
			.catch(() => null);
		if (Array.isArray(fromIdb) && fromIdb.length > 0) return fromIdb;
		const raw = await observer.evaluate(
			() =>
				new Promise((resolve) =>
					chrome.storage.local.get(["perch-setup"], (d) =>
						resolve(d["perch-setup"] ?? null),
					),
				),
		);
		if (!raw) return fromIdb;
		try {
			const cards = JSON.parse(raw).state.cards;
			return Array.isArray(cards) && cards.length ? cards : fromIdb;
		} catch {
			return fromIdb;
		}
	}

	const totalCards = REAL_URLS.length + 1;
	let seeded = null;
	for (let i = 0; i < 30; i++) {
		await sleep(500);
		seeded = await readCards();
		if (seeded && seeded.length === totalCards) break;
	}
	record(
		`seed: ${totalCards} real-site cards persisted`,
		seeded?.length === totalCards,
		`cards=${seeded?.length}`,
	);

	await sw.evaluate(() => {
		globalThis.__laneTrace = [];
		const api = globalThis.browser ?? chrome;
		const orig = {
			windowsCreate: api.windows.create.bind(api.windows),
			tabsCreate: api.tabs.create.bind(api.tabs),
			tabsUpdate: api.tabs.update.bind(api.tabs),
			captureVisibleTab: api.tabs.captureVisibleTab.bind(api.tabs),
			tabsQuery: api.tabs.query.bind(api.tabs),
			windowsGetAll: api.windows.getAll.bind(api.windows),
		};
		const trace = globalThis.__laneTrace;
		api.windows.create = async (...args) => {
			trace.push({ method: "windows.create", args: [args[0]?.url ?? ""] });
			return orig.windowsCreate(...args);
		};
		api.tabs.create = async (...args) => {
			const r = await orig.tabsCreate(...args);
			trace.push({ method: "tabs.create", tabId: r?.id, url: args[0]?.url });
			return r;
		};
		api.tabs.update = async (...args) => {
			trace.push({ method: "tabs.update", tabId: args[0], opts: args[1] });
			return orig.tabsUpdate(...args);
		};
		api.tabs.captureVisibleTab = async (...args) => {
			const entry = { method: "captureVisibleTab", windowId: args[0] };
			try {
				const wins = await orig.windowsGetAll({ populate: false });
				entry.focusedWindowId = wins.find((w) => w.focused)?.id ?? null;
				const active = await orig.tabsQuery({
					active: true,
					windowId: args[0],
				});
				entry.activeTabId = active[0]?.id ?? null;
			} catch (e) {
				entry.snapshotError = String(e);
			}
			trace.push(entry);
			return orig.captureVisibleTab(...args);
		};
	});

	const granted = await sw.evaluate(() =>
		chrome.permissions.contains({ origins: ["<all_urls>"] }),
	);
	record("permission: <all_urls> granted via test manifest", granted === true);

	await observer.evaluate(() => {
		window.__progress = [];
		chrome.runtime.onMessage.addListener((m) => {
			if (m?.type === "refresh:progress") window.__progress.push(m);
		});
	});

	const cardIds = REAL_URLS.map((_, i) => `real-${i}`);
	const t0 = Date.now();
	const resp = await observer.evaluate(
		(ids) =>
			chrome.runtime.sendMessage({ type: "refresh:batch", cardIds: ids }),
		cardIds,
	);
	record(
		"batch accepted",
		resp?.accepted === true && resp?.ok === true,
		JSON.stringify(resp),
	);

	// No manual focus/tab clicks from here: the lane focuses itself.
	let terminal = null;
	for (let i = 0; i < 480; i++) {
		await sleep(1500);
		terminal = await observer
			.evaluate(
				() =>
					(window.__progress || [])
						.filter((e) => e.status === "done" || e.status === "cancelled")
						.at(-1) || null,
			)
			.catch(() => null);
		if (terminal) break;
	}
	const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
	record(
		`batch terminated (${elapsed}s)`,
		terminal?.status === "done",
		JSON.stringify({
			status: terminal?.status,
			updated: terminal?.updated,
			failed: terminal?.failed,
		}),
	);

	const after = await readCards();
	const byId = new Map((after || []).map((c) => [c.id, c]));
	const recent = new Map((terminal?.recent || []).map((r) => [r.cardId, r]));
	const unaccounted = REAL_URLS.map((_, i) => `real-${i}`).filter((id) => {
		const landed = !!byId.get(id)?.thumbId;
		const failedWithError =
			recent.get(id)?.ok === false &&
			typeof recent.get(id)?.error === "string" &&
			recent.get(id).error.length > 0;
		return !landed && !failedWithError;
	});
	const landed = REAL_URLS.map((_, i) => byId.get(`real-${i}`)).filter(
		(c) => c?.thumbId,
	).length;
	record(
		"every real-site item accounted (thumb landed or logged per-item error)",
		unaccounted.length === 0 &&
			(terminal?.updated ?? 0) + (terminal?.failed ?? 0) === REAL_URLS.length,
		JSON.stringify({
			landed,
			updated: terminal?.updated,
			failed: terminal?.failed,
			unaccounted,
			errors: (terminal?.recent || []).filter((r) => !r.ok),
		}),
	);

	// Spot-check landed thumbs are real screenshots (IDB payload sizes).
	const sizeSpot = await observer.evaluate(
		async (ids) => {
			const db = await new Promise((resolve, reject) => {
				const r = indexedDB.open("perch-db");
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			});
			const out = [];
			for (const id of ids) {
				const dataUrl = await new Promise((resolve) => {
					const rq = db
						.transaction("thumbnails", "readonly")
						.objectStore("thumbnails")
						.get(id);
					rq.onsuccess = () => resolve(rq.result);
					rq.onerror = () => resolve(null);
				});
				out.push(typeof dataUrl === "string" ? dataUrl.length : 0);
			}
			db.close();
			return out;
		},
		(after || [])
			.filter((c) => c.thumbId)
			.slice(0, 3)
			.map((c) => c.thumbId),
	);
	record(
		"landed thumbs are real screenshots (spot-checked sizes)",
		sizeSpot.length > 0 && sizeSpot.every((n) => n > 3000),
		`sizes=${sizeSpot.join(",")}`,
	);

	const trace = await sw.evaluate(() => globalThis.__laneTrace || []);
	const windowCreates = trace.filter(
		(t) => t.method === "windows.create",
	).length;
	const tabCreates = trace.filter((t) => t.method === "tabs.create");
	const captures = trace.filter((t) => t.method === "captureVisibleTab");
	const laneTabIds = new Set(
		trace
			.filter((t) => t.method === "tabs.update" && t.opts?.url)
			.map((t) => t.tabId),
	);
	const laneTabId = [...laneTabIds][0];
	record(
		"exactly 1 capture window created for the real-site batch",
		windowCreates === 1,
		`windows.create=${windowCreates}`,
	);
	record(
		"exactly 1 lane tab created via tabs.create",
		tabCreates.length === 1,
		`tabs.create=${tabCreates.length} ids=${tabCreates.map((t) => t.tabId).join(",")}`,
	);
	record(
		"all navigations went to the single lane tab",
		laneTabIds.size === 1,
		`lane tabs=${[...laneTabIds].join(",")}`,
	);
	const focusedCaptures = captures.filter(
		(c) => c.focusedWindowId === c.windowId && c.activeTabId === laneTabId,
	).length;
	record(
		"every capture ran focused + lane tab active (SW trace)",
		captures.length > 0 && focusedCaptures === captures.length,
		`captures=${captures.length} focused+active=${focusedCaptures} lane=${laneTabId}`,
	);
	const readyLines = swConsole.filter((l) =>
		l.includes("[refresh] capture-ready"),
	);
	const readyOk = readyLines.filter(
		(l) => l.includes("focused=true") && l.includes("active=true"),
	).length;
	record(
		"worker capture-ready logs focused+active for every landed card",
		readyOk >= landed,
		`readyLines=${readyLines.length} focusedActive=${readyOk} landed=${landed}`,
	);

	// Auto-capture on a real visited thumb-less site.
	const traceBeforeAuto = (
		await sw.evaluate(() => globalThis.__laneTrace || [])
	).length;
	const visit = await context.newPage();
	await visit.goto(AUTO_URL, { waitUntil: "load" });
	let autoCard = null;
	for (let i = 0; i < 30; i++) {
		await sleep(1000);
		autoCard = (await readCards())?.find((c) => c.id === "card-auto-real");
		if (autoCard?.thumbId) break;
	}
	record(
		"auto-capture: real visited thumb-less site gains thumb with no manual steps",
		!!autoCard?.thumbId,
		JSON.stringify(autoCard),
	);
	const traceAfterAuto = await sw.evaluate(() => globalThis.__laneTrace || []);
	const autoTrace = traceAfterAuto.slice(traceBeforeAuto);
	record(
		"auto-capture created no new window/tab surface",
		autoTrace.filter((t) => t.method === "windows.create").length === 0 &&
			autoTrace.filter((t) => t.method === "tabs.create").length === 0,
		JSON.stringify(autoTrace.map((t) => t.method)),
	);
	await visit.close().catch(() => {});
} finally {
	await context.close().catch(() => {});
	fs.writeFileSync(manifestPath, originalManifest);
}

const failed = results.filter((r) => !r.pass);
console.log(
	`\n${results.length - failed.length}/${results.length} checks passed` +
		(failed.length ? ` — FAILED: ${failed.map((r) => r.name).join("; ")}` : ""),
);
process.exitCode = failed.length ? 1 : 0;
