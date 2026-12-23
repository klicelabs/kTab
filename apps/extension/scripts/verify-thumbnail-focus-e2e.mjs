/**
 * E2E (round-3): focus-loss pause/resume + capture-window-closed recovery.
 *
 * Defect A (round 2 manual retest): opening ANY other app over the browser
 * mid-batch turned the capture-ready focus assertion into per-item errors
 * for the whole queue. Required: PAUSE on focus loss, resume on refocus,
 * zero focus-loss-caused errors.
 * Defect B: the capture window must be one lane for the whole batch,
 * minimized between captures; if the user closes it mid-batch the lane is
 * recreated ONCE and the batch completes — no per-item open/close loop.
 *
 * Both legs seed 22 REAL public sites and drive the batch with no manual
 * focus steps (the overlay window is created/removed by the harness only
 * to simulate the user's other app).
 *
 * Run: cd apps/extension && node scripts/verify-thumbnail-focus-e2e.mjs
 * Requires network. Headful Chromium, no occlusion overrides.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const OUTPUT_DIR = path.resolve("./.output/chrome-mv3");
const LEG = process.env.FOCUS_LEG || "all";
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

function seedState(prefix) {
	const cards = [];
	const itemOrder = { __root__: ["folder:default"], default: [] };
	REAL_URLS.forEach((url, i) => {
		const id = `${prefix}-${i}`;
		cards.push({
			id,
			folderId: "default",
			title: url,
			url,
			favicon: null,
			thumbId: null,
			order: i,
			titleSource: null,
			origin: "local",
			capturedAt: null,
		});
		itemOrder.default.push(`card:${id}`);
	});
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
	console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-focus-e2e-"));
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
let observer;
try {
	[sw] = context.serviceWorkers();
	if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 60000 });
	const extensionId = new URL(sw.url()).host;
	context.on("serviceworker", (w) => {
		w.on("console", (m) => swConsole.push(m.text()));
	});
	sw.on("console", (m) => swConsole.push(m.text()));

	observer = await context.newPage();
	await observer.bringToFront().catch(() => {});
	await observer.goto(`chrome-extension://${extensionId}/newtab.html`);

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

	async function installProgressTap() {
		await observer.evaluate(() => {
			window.__progress = [];
			chrome.runtime.onMessage.addListener((m) => {
				if (m?.type === "refresh:progress") window.__progress.push(m);
			});
		});
	}

	async function seed(prefix) {
		const s = seedState(prefix);
		await observer.evaluate(
			(seed) =>
				new Promise((res, rej) => {
					chrome.storage.local.set(
						{ "perch-setup": JSON.stringify(seed) },
						() => (chrome.runtime.lastError ? rej(chrome.runtime.lastError) : res()),
					);
				}),
			s,
		);
		// Cards also live in the IDB bookmark-tree once any write compacts
		// the envelope; write both stores or reseeds between legs keep
		// serving the previous leg's cards.
		await observer.evaluate(async (state) => {
			const db = await new Promise((resolve, reject) => {
				const r = indexedDB.open("perch-db");
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			});
			await new Promise((resolve, reject) => {
				const rq = db
					.transaction("bookmark-tree", "readwrite")
					.objectStore("bookmark-tree")
					.put(
						{
							cards: state.cards,
							folders: state.folders,
							itemOrder: state.itemOrder,
						},
						"current",
					);
				rq.onsuccess = () => resolve();
				rq.onerror = () => reject(rq.error);
			});
			db.close();
		}, s.state);
		await observer.reload({ waitUntil: "load" });
		await observer
			.waitForFunction(
				() => document.querySelectorAll("[data-marquee-id]").length >= 2,
				null,
				{ timeout: 15000 },
			)
			.catch(() => {});
		await installProgressTap();
		let cards = null;
		for (let i = 0; i < 30; i++) {
			await sleep(500);
			cards = await readCards();
			if (cards && cards.length === REAL_URLS.length) break;
		}
		return cards;
	}

	// SW trace wrapper (installed once; survives observer reloads).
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
			const entry = {
				method: "captureVisibleTab",
				windowId: args[0],
				at: Date.now(),
			};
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

	async function traceSlice() {
		return sw.evaluate(() => globalThis.__laneTrace || []);
	}

	async function waitCompletedAtLeast(n, timeoutMs) {
		const t0 = Date.now();
		while (Date.now() - t0 < timeoutMs) {
			const done = await observer
				.evaluate(
					() =>
						(window.__progress || []).filter(
							(e) => e.status === "done" || e.status === "cancelled",
						).at(-1) || null,
				)
				.catch(() => null);
			if (done) return done;
			const completed = await observer
				.evaluate(
					() =>
						(window.__progress || []).at(-1)?.completed ?? 0,
				)
				.catch(() => 0);
			if (completed >= n) return null;
			await sleep(1000);
		}
		return null;
	}

	async function waitTerminal(timeoutMs) {
		const t0 = Date.now();
		while (Date.now() - t0 < timeoutMs) {
			const done = await observer
				.evaluate(
					() =>
						(window.__progress || []).filter(
							(e) => e.status === "done" || e.status === "cancelled",
						).at(-1) || null,
				)
				.catch(() => null);
			if (done) return done;
			await sleep(1500);
		}
		return null;
	}

	function legAssertions(leg, _traceFrom, terminal, cardsAfter, ids) {
		const byId = new Map((cardsAfter || []).map((c) => [c.id, c]));
		const recent = new Map((terminal?.recent || []).map((r) => [r.cardId, r]));
		const unaccounted = ids.filter((id) => {
			const landed = !!byId.get(id)?.thumbId;
			const failedWithError =
				recent.get(id)?.ok === false &&
				typeof recent.get(id)?.error === "string" &&
				recent.get(id).error.length > 0;
			return !landed && !failedWithError;
		});
		const landed = ids.filter((id) => byId.get(id)?.thumbId).length;
		record(
			`${leg}: every item accounted (thumb or logged per-item error)`,
			unaccounted.length === 0 &&
				(terminal?.updated ?? 0) + (terminal?.failed ?? 0) === ids.length,
			JSON.stringify({
				landed,
				updated: terminal?.updated,
				failed: terminal?.failed,
				unaccounted,
				errors: (terminal?.recent || []).filter((r) => !r.ok),
			}),
		);
		return { landed, unaccounted };
	}

	// ── Leg 1: focus loss mid-batch pauses, refocus resumes ──
	if (LEG === "all" || LEG === "focus") {
		const seeded = await seed("focus");
		record("focus leg seed", seeded?.length === REAL_URLS.length, `cards=${seeded?.length}`);
		const ids = REAL_URLS.map((_, i) => `focus-${i}`);
		const traceFrom = (await traceSlice()).length;
		const resp = await observer.evaluate(
			(ids) => chrome.runtime.sendMessage({ type: "refresh:batch", cardIds: ids }),
			ids,
		);
		record("focus leg batch accepted", resp?.accepted === true, JSON.stringify(resp));
		const observerWindowId = await observer.evaluate(async () => {
			const w = await chrome.windows.getCurrent();
			return w.id;
		});
		await waitCompletedAtLeast(5, 300000);
		// Simulate any other app over the browser at OS level: a real
		// Notepad window takes foreground focus, so NO browser window is
		// focused (a second browser window would not reproduce this —
		// the lane can simply steal focus back from it).
		const overlay = spawn("notepad.exe", [], { detached: false });
		await sleep(2500);
		const completedAtOverlayStart = await observer.evaluate(
			() => (window.__progress || []).at(-1)?.completed ?? 0,
		).catch(() => 0);
		await sleep(20000);
		const midTerminal = await observer.evaluate(
			() =>
				(window.__progress || []).filter(
					(e) => e.status === "done" || e.status === "cancelled",
				).at(-1) || null,
		);
		const pausedSeen = await observer.evaluate(() =>
			(window.__progress || []).some((e) => e.status === "paused"),
		);
		const completedAtOverlayEnd = await observer.evaluate(
			() => (window.__progress || []).at(-1)?.completed ?? 0,
		).catch(() => 0);
		record(
			"focus leg: batch neither terminated nor errored while overlay has focus (paused or kept capturing)",
			!midTerminal &&
				(pausedSeen === true || completedAtOverlayEnd > completedAtOverlayStart),
			`terminal=${JSON.stringify(midTerminal)} pausedSeen=${pausedSeen} completedAtOverlayStart=${completedAtOverlayStart} completedAtOverlayEnd=${completedAtOverlayEnd}`,
		);
		overlay.kill();
		await sleep(1000);
		// The user comes back to the browser: refocus the main window
		// (removing the overlay alone may leave no browser window focused,
		// which is exactly the paused state the lane must survive until
		// focus returns — this simulates the return).
		await observer.evaluate(
			async (id) =>
				await chrome.windows.update(id, { focused: true }),
			observerWindowId,
		);
		const terminal = await waitTerminal(600000);
		const after = await readCards();
		const { landed } = legAssertions("focus leg", traceFrom, terminal, after, ids);
		record(
			"focus leg: all items landed after refocus, zero focus-loss failures",
			terminal?.failed === 0 && landed === ids.length,
			JSON.stringify({ failed: terminal?.failed, landed }),
		);
		const slice = (await traceSlice()).slice(traceFrom);
		const laneWindowCreates = slice.filter(
			(t) => t.method === "windows.create" && String(t.args?.[0]).includes("capture.html"),
		).length;
		const tabCreates = slice.filter((t) => t.method === "tabs.create");
		const captures = slice.filter((t) => t.method === "captureVisibleTab");
		// Tab-switcher preview captures of the observer tab also pass
		// through the lane scheduler; lane assertions cover only captures
		// whose active tab is the lane tab.
		const laneCaptures = captures.filter(
			(c) => c.activeTabId === tabCreates[0]?.tabId,
		);
		record(
			"focus leg: one lane window + one lane tab for the whole batch",
			laneWindowCreates === 1 && tabCreates.length === 1,
			`laneWindows=${laneWindowCreates} tabs.create=${tabCreates.length}`,
		);
		record(
			"focus leg: every lane capture ran focused + lane tab active",
			laneCaptures.length >= ids.length &&
				laneCaptures.every((c) => c.focusedWindowId === c.windowId),
			`laneCaptures=${laneCaptures.length} allCaptures=${captures.length} (incl. previews)`,
		);
	}

	// ── Leg 2: capture window closed mid-batch recreates lane once ──
	if (LEG === "all" || LEG === "close") {
		const seeded = await seed("close");
		record("close leg seed", seeded?.length === REAL_URLS.length, `cards=${seeded?.length}`);
		const ids = REAL_URLS.map((_, i) => `close-${i}`);
		const traceFrom = (await traceSlice()).length;
		const resp = await observer.evaluate(
			(ids) => chrome.runtime.sendMessage({ type: "refresh:batch", cardIds: ids }),
			ids,
		);
		record("close leg batch accepted", resp?.accepted === true, JSON.stringify(resp));
		await waitCompletedAtLeast(5, 300000);
		const captureWindowId = await sw.evaluate(async () => {
			const wins = await chrome.windows.getAll({ populate: true });
			const hit = wins.find((w) =>
				(w.tabs || []).some((t) => (t.url || "").includes("/capture.html#")),
			);
			return hit?.id ?? null;
		});
		record("close leg: capture window found mid-batch", captureWindowId !== null, `window=${captureWindowId}`);
		if (captureWindowId !== null) {
			await sw.evaluate(
				async (id) => await chrome.windows.remove(id),
				captureWindowId,
			);
		}
		const terminal = await waitTerminal(600000);
		const after = await readCards();
		const { landed } = legAssertions("close leg", traceFrom, terminal, after, ids);
		record(
			"close leg: batch completes after window close, zero failures",
			terminal?.failed === 0 && landed === ids.length,
			JSON.stringify({ failed: terminal?.failed, landed }),
		);
		const slice = (await traceSlice()).slice(traceFrom);
		const laneWindowCreates = slice.filter(
			(t) => t.method === "windows.create" && String(t.args?.[0]).includes("capture.html"),
		).length;
		const tabCreates = slice.filter((t) => t.method === "tabs.create");
		record(
			"close leg: lane window recreated exactly once (2 total), no open/close loop",
			laneWindowCreates === 2 && tabCreates.length === 2,
			`laneWindows=${laneWindowCreates} tabs.create=${tabCreates.length} (initial + one recreate)`,
		);
		const laneIds = new Set(tabCreates.map((t) => t.tabId));
		const captures = slice.filter((t) => t.method === "captureVisibleTab");
		const laneCaptures = captures.filter((c) => laneIds.has(c.activeTabId));
		record(
			"close leg: every lane capture ran focused + a lane tab active",
			laneCaptures.length >= ids.length &&
				laneCaptures.every((c) => c.focusedWindowId === c.windowId),
			`laneCaptures=${laneCaptures.length} allCaptures=${captures.length} lanes=${[...laneIds].join(",")}`,
		);
	}
	// ── Leg 3: browser minimized mid-batch ──
	// Ideal: captures keep landing while minimized (only if the platform
	// truly allows it). Acceptable: pause-and-resume with zero
	// minimize-caused errors. Error flood is the bug. The leg records
	// which happened (progress advancing during the minimized window).
	if (LEG === "all" || LEG === "min") {
		const seeded = await seed("min");
		record("min leg seed", seeded?.length === REAL_URLS.length, `cards=${seeded?.length}`);
		const ids = REAL_URLS.map((_, i) => `min-${i}`);
		const traceFrom = (await traceSlice()).length;
		const resp = await observer.evaluate(
			(ids) => chrome.runtime.sendMessage({ type: "refresh:batch", cardIds: ids }),
			ids,
		);
		record("min leg batch accepted", resp?.accepted === true, JSON.stringify(resp));
		await waitCompletedAtLeast(5, 300000);
		const mainWindowId = await observer.evaluate(async () => {
			const w = await chrome.windows.getCurrent();
			await chrome.windows.update(w.id, { state: "minimized" });
			return w.id;
		});
		const completedAtMinStart = await observer.evaluate(
			() => (window.__progress || []).at(-1)?.completed ?? 0,
		);
		const minStartAt = Date.now();
		await sleep(20000);
		const minEndAt = Date.now();
		const midMin = await observer.evaluate(() => ({
			done: (window.__progress || []).some(
				(e) => e.status === "done" || e.status === "cancelled",
			),
			paused: (window.__progress || []).some((e) => e.status === "paused"),
			completed: (window.__progress || []).at(-1)?.completed ?? 0,
		}));
		await observer.evaluate(
			async (id) =>
				await chrome.windows.update(id, { state: "normal", focused: true }),
			mainWindowId,
		);
		const terminal = await waitTerminal(600000);
		const after = await readCards();
		const { landed } = legAssertions("min leg", traceFrom, terminal, after, ids);
		const slice = (await traceSlice()).slice(traceFrom);
		const capturesWhileMinimized = slice.filter(
			(t) =>
				t.method === "captureVisibleTab" &&
				typeof t.at === "number" &&
				t.at >= minStartAt &&
				t.at <= minEndAt,
		).length;
		record(
			"min leg: all landed after restore, zero minimize-caused failures",
			terminal?.failed === 0 && landed === ids.length,
			JSON.stringify({
				failed: terminal?.failed,
				landed,
				completedAtMinStart,
				mid: midMin,
				capturesWhileMinimized,
				errors: (terminal?.recent || []).filter((r) => !r.ok),
			}),
		);
	}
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
