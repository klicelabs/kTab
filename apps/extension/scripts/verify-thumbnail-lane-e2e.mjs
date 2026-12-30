/**
 * E2E: single-lane thumbnail refresh in real headful Chromium.
 *
 * Round-1 defect this guards: the capture window was created unfocused and
 * never focused before captureVisibleTab, so in real Chrome (occluded /
 * background window) every capture after the first failed until the user
 * manually clicked into the capture window. Local harnesses masked it
 * (headless + occlusion overrides). This run therefore launches headful
 * Chromium with NO background-rendering overrides and drives a bulk batch
 * of 20 with ZERO manual focus/tab clicks, asserting:
 *
 *   - all 20 thumbs land in storage (with per-card pixel spot-checks)
 *   - exactly 1 capture window and 1 lane tab are created for the batch
 *   - every captureVisibleTab call ran with its window focused and the
 *     lane tab active (SW API trace), matching the worker's own
 *     "[refresh] capture-ready" log lines
 *   - auto-capture still lands after visiting a saved thumb-less site
 *
 * Run: cd apps/extension && node scripts/verify-thumbnail-lane-e2e.mjs
 * (node, not bun — see verify-thumbnail-refresh-e2e.mjs header.)
 * Read-only diagnostic harness: writes nothing to the repo (throwaway
 * profile; the built manifest patch below is restored on exit).
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const OUTPUT_DIR = path.resolve("./.output/chrome-mv3");
const COUNT = 20;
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

const COLORS = [
	[181, 68, 45],
	[45, 111, 181],
	[61, 143, 78],
	[143, 61, 143],
	[181, 120, 45],
	[45, 127, 181],
];
const requests = [];
const server = http.createServer((req, res) => {
	requests.push(req.url);
	const idx = Number((req.url.match(/\/p(\d+)/) || [])[1] || 0);
	const [r, g, b] = COLORS[idx % COLORS.length];
	res.writeHead(200, {
		"content-type": "text/html",
		"cache-control": "no-store",
	});
	res.end(
		`<!doctype html><html style="margin:0;background:rgb(${r},${g},${b})"><head><title>page ${idx}</title></head><body style="background:rgb(${r},${g},${b});color:#fff;font:48px sans-serif;padding:40px">page-${idx}</body></html>`,
	);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;

function seedState() {
	const cards = [];
	const itemOrder = { __root__: ["folder:default"], default: [] };
	for (let i = 0; i < COUNT; i++) {
		const id = `card-${i}`;
		cards.push({
			id,
			folderId: "default",
			title: `page-${i}`,
			url: `${origin}/p${i}`,
			favicon: null,
			thumbId: null,
			order: i,
			titleSource: null,
			origin: "local",
			capturedAt: null,
		});
		itemOrder.default.push(`card:${id}`);
	}
	cards.push({
		id: "card-auto",
		folderId: "default",
		title: "auto-page",
		url: `${origin}/p${COUNT}`,
		favicon: null,
		thumbId: null,
		order: COUNT,
		titleSource: null,
		origin: "local",
		capturedAt: null,
	});
	itemOrder.default.push("card:card-auto");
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

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-lane-e2e-"));
const context = await chromium.launchPersistentContext(userDataDir, {
	headless: false,
	channel: "chromium",
	viewport: null,
	args: [
		`--disable-extensions-except=${OUTPUT_DIR}`,
		`--load-extension=${OUTPUT_DIR}`,
		"--no-first-run",
		"--start-maximized",
		// Deliberately NO CalculateNativeWinOcclusion / background-rendering
		// overrides: this is the real-Chrome condition that broke round 1.
	],
});
const swConsole = [];
let extensionId;
let sw;
try {
	[sw] = context.serviceWorkers();
	if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 60000 });
	extensionId = new URL(sw.url()).host;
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

	let seeded = null;
	for (let i = 0; i < 30; i++) {
		await sleep(500);
		seeded = await readCards();
		if (seeded && seeded.length === COUNT + 1) break;
	}
	record(
		"seed: 21 cards (20 bulk + 1 auto) persisted",
		seeded?.length === COUNT + 1,
		`cards=${seeded?.length}`,
	);

	// SW API trace: count surface creation and snapshot focus/active at
	// every captureVisibleTab call. Wrappers call through to the originals.
	await sw.evaluate(() => {
		globalThis.__laneTrace = [];
		const api = globalThis.browser ?? chrome;
		const orig = {
			windowsCreate: api.windows.create.bind(api.windows),
			windowsUpdate: api.windows.update.bind(api.windows),
			tabsCreate: api.tabs.create.bind(api.tabs),
			tabsUpdate: api.tabs.update.bind(api.tabs),
			tabsRemove: api.tabs.remove.bind(api.tabs),
			windowsRemove: api.windows.remove.bind(api.windows),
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
		api.tabs.remove = async (...args) => {
			trace.push({ method: "tabs.remove", tabId: args[0] });
			return orig.tabsRemove(...args);
		};
		api.windows.remove = async (...args) => {
			trace.push({ method: "windows.remove", windowId: args[0] });
			return orig.windowsRemove(...args);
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

	const cardIds = seed.state.cards
		.filter((c) => c.id !== "card-auto")
		.map((c) => c.id);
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

	// NOTE: no bringToFront, no tab clicks, no focus changes from here on —
	// the lane must focus/activate/assert by itself, like real desktop use.
	let terminal = null;
	for (let i = 0; i < 110; i++) {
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
		`bulk terminal done with all ${COUNT} updated (elapsed ${elapsed}s)`,
		terminal?.status === "done" &&
			terminal?.updated === COUNT &&
			terminal?.failed === 0,
		JSON.stringify({
			status: terminal?.status,
			updated: terminal?.updated,
			failed: terminal?.failed,
			errors: (terminal?.recent || []).filter((r) => !r.ok),
		}),
	);

	const after = await readCards();
	const thumbed = (after || []).filter(
		(c) => c.id !== "card-auto" && c.thumbId,
	).length;
	record(
		`all ${COUNT} thumbs landed in storage`,
		thumbed === COUNT,
		`thumbed=${thumbed}/${COUNT}`,
	);

	// Pixel spot-checks: first, middle, last cards carry their own color.
	async function pixelOf(thumbId) {
		return observer.evaluate(async (id) => {
			const db = await new Promise((resolve, reject) => {
				const r = indexedDB.open("perch-db");
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			});
			const dataUrl = await new Promise((resolve, reject) => {
				const rq = db
					.transaction("thumbnails", "readonly")
					.objectStore("thumbnails")
					.get(id);
				rq.onsuccess = () => resolve(rq.result);
				rq.onerror = () => reject(rq.error);
			});
			db.close();
			if (typeof dataUrl !== "string") return null;
			const img = new Image();
			img.src = dataUrl;
			await img.decode();
			const canvas = document.createElement("canvas");
			canvas.width = img.naturalWidth;
			canvas.height = img.naturalHeight;
			const ctx = canvas.getContext("2d");
			ctx.drawImage(img, 0, 0);
			return [...ctx.getImageData(10, 10, 1, 1).data].slice(0, 3);
		}, thumbId);
	}
	for (const idx of [0, Math.floor(COUNT / 2), COUNT - 1]) {
		const card = (after || []).find((c) => c.id === `card-${idx}`);
		const rgb = card?.thumbId
			? await pixelOf(card.thumbId).catch(() => null)
			: null;
		const expected = COLORS[idx % COLORS.length];
		const ok =
			Array.isArray(rgb) &&
			expected.every((v, i) => Math.abs(v - rgb[i]) <= 10);
		record(
			`pixels: card-${idx} carries its own page color`,
			ok,
			JSON.stringify(rgb),
		);
	}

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
	record(
		"exactly 1 capture window created for the batch",
		windowCreates === 1,
		`windows.create=${windowCreates}`,
	);
	record(
		"exactly 1 lane tab created via tabs.create (anchor rides windows.create)",
		tabCreates.length === 1,
		`tabs.create=${tabCreates.length} ids=${tabCreates.map((t) => t.tabId).join(",")}`,
	);
	record(
		"all navigations went to the single lane tab",
		laneTabIds.size === 1,
		`lane tabs=${[...laneTabIds].join(",")}`,
	);
	const laneTabId = [...laneTabIds][0];
	const focusedCaptures = captures.filter(
		(c) => c.focusedWindowId === c.windowId && c.activeTabId === laneTabId,
	).length;
	record(
		"every capture ran focused + lane tab active (SW trace)",
		captures.length >= COUNT && focusedCaptures === captures.length,
		`captures=${captures.length} focused+active=${focusedCaptures} lane=${laneTabId}`,
	);
	const readyLines = swConsole.filter((l) =>
		l.includes("[refresh] capture-ready"),
	);
	const readyOk = readyLines.filter(
		(l) => l.includes("focused=true") && l.includes("active=true"),
	).length;
	// One ready line per successful attempt (retries add more); every card
	// must have at least one focused+active line.
	record(
		"worker capture-ready logs show focused+active per card",
		readyOk >= COUNT,
		`readyLines=${readyLines.length} focusedActive=${readyOk}`,
	);

	// Auto-capture leg: visit the saved thumb-less site (a real user visit
	// activates its own tab — no lane involvement, no manual fix-ups).
	const traceBeforeAuto = (
		await sw.evaluate(() => globalThis.__laneTrace || [])
	).length;
	const visit = await context.newPage();
	await visit.goto(`${origin}/p${COUNT}`, { waitUntil: "load" });
	let autoCard = null;
	for (let i = 0; i < 25; i++) {
		await sleep(1000);
		autoCard = (await readCards())?.find((c) => c.id === "card-auto");
		if (autoCard?.thumbId) break;
	}
	record(
		"auto-capture: visited thumb-less site gains thumb with no manual steps",
		!!autoCard?.thumbId,
		JSON.stringify(autoCard),
	);
	const traceAfterAuto = await sw.evaluate(() => globalThis.__laneTrace || []);
	const autoCaptures = traceAfterAuto.slice(traceBeforeAuto);
	record(
		"auto-capture created no new window/tab surface",
		autoCaptures.filter((t) => t.method === "windows.create").length === 0 &&
			autoCaptures.filter((t) => t.method === "tabs.create").length === 0,
		JSON.stringify(autoCaptures.map((t) => t.method)),
	);
	await visit.close().catch(() => {});
} finally {
	await context.close().catch(() => {});
	fs.writeFileSync(manifestPath, originalManifest);
	await new Promise((r) => server.close(r));
}

const failed = results.filter((r) => !r.pass);
console.log(
	`\n${results.length - failed.length}/${results.length} checks passed` +
		(failed.length ? ` — FAILED: ${failed.map((r) => r.name).join("; ")}` : ""),
);
process.exitCode = failed.length ? 1 : 0;
