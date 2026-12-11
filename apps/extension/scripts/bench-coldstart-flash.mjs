/**
 * Cold-start flash probe (diagnostic, not a test).
 * Mobile viewport + returning-user state (Pexels photo cached in IDB,
 * mirrors written): fresh page loads like "open new tab", recording the
 * paint timeline (first paint, bg-layer changes, first cells, long tasks)
 * with a screenshot series so each visible flash stage is timestamped.
 * Run: cd apps/extension && bun run build && node scripts/bench-coldstart-flash.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { INSTRUMENT_SCRIPT, launchExtension } from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results", "coldstart");
fs.mkdirSync(OUT, { recursive: true });

const RECORDER = `
(() => {
	const rec = (window.__ktabFlash = { paints: [], bg: [], cells: [], longs: [] });
	try { new PerformanceObserver((l) => { for (const e of l.getEntries()) rec.paints.push({ n: e.name, t: Math.round(e.startTime) }); }).observe({ type: "paint", buffered: true }); } catch {}
	try { new PerformanceObserver((l) => { for (const e of l.getEntries()) rec.longs.push({ t: Math.round(e.startTime), d: Math.round(e.duration) }); }).observe({ type: "longtask", buffered: true }); } catch {}
	const sample = () => {
		const bgEl = document.getElementById("bg-layer");
		const sig = bgEl ? getComputedStyle(bgEl).backgroundImage.slice(0, 70) : "";
		const lb = rec.bg[rec.bg.length - 1];
		if (!lb || lb.sig !== sig) rec.bg.push({ t: Math.round(performance.now()), sig });
		const n = document.querySelectorAll("[data-marquee-id]").length;
		const lc = rec.cells[rec.cells.length - 1];
		if (!lc || lc.n !== n) rec.cells.push({ t: Math.round(performance.now()), n });
	};
	const mo = new MutationObserver(sample);
	const begin = () => { mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] }); sample(); };
	if (document.documentElement) begin(); else document.addEventListener("DOMContentLoaded", begin);
})();
`;

function seedState() {
	const folders = [
		{ id: "folder-1", name: "Folder 1", order: 0, parentId: null },
		{ id: "folder-2", name: "Folder 2", order: 1, parentId: null },
		{ id: "folder-3", name: "Folder 3", order: 2, parentId: null },
	];
	const itemOrder = { __root__: folders.map((f) => `folder:${f.id}`) };
	const cards = [];
	let seq = 0;
	for (const f of folders) {
		itemOrder[f.id] = [];
		for (let c = 0; c < 24; c += 1) {
			seq += 1;
			cards.push({
				id: `card-${seq}`,
				folderId: f.id,
				title: `Bookmark ${seq}`,
				url: `https://example.com/${seq}`,
				favicon: null,
				thumbId: null,
				order: c,
				titleSource: null,
				origin: "local",
				capturedAt: null,
			});
			itemOrder[f.id].push(`card:card-${seq}`);
		}
	}
	return {
		state: {
			folders,
			cards,
			itemOrder,
			activeFolderId: "folder-1",
			settings: {
				tileSize: "medium",
				maxColumns: 7,
				showTitle: true,
				showDeleteButton: false,
				openInNewTab: true,
				dialLayout: "card",
				cardAspect: "horizontal",
				gridFit: false,
				iconShowLabel: true,
				defaultTitleSource: null,
				thumbnailCapture: { enabled: false, delayMs: 1200 },
				background: {
					type: "pexels",
					color: "#7c9cc4",
					gradientId: null,
					imageId: null,
					customWallpaper: null,
					blur: 0,
					brightness: 100,
					opacity: 100,
					pexelsQuery: "nature",
					pexelsFrequency: "daily",
					pexelsPreviousFrequency: null,
					pexelsLastFetched: Date.now(),
					pexelsLastPeriod: null,
					pexelsImageId: "pexels_probe",
					pexelsPhoto: {
						id: 1,
						url: "https://www.pexels.com/photo/1",
						photographer: "Probe",
						photographerUrl: "https://www.pexels.com/@probe",
					},
				},
				clock: {
					enabled: true,
					dateEnabled: true,
					format24: true,
					showSeconds: false,
					size: 72,
					dateSize: 16,
					timezone: "auto",
				},
				greeting: { enabled: true, name: "", size: 28 },
				search: {
					enabled: true,
					engine: "https://duckduckgo.com/?q=%s",
					placeholder: "Search",
					iconMode: "search",
					width: 560,
				},
				quickLinks: {
					enabled: true,
					items: [{ id: "ql-1", label: "GitHub", url: "https://github.com" }],
				},
				appearanceMode: process.env.KTAB_APPEARANCE ?? "liquid",
				colorScheme: "dark",
				accentColor: "blue",
				glassIntensity: 60,
			},
		},
		version: 0,
	};
}

const { context, extensionId } = await launchExtension({ headless: true });
const url = `chrome-extension://${extensionId}/newtab.html`;

// Bootstrap: first load writes mirrors + a real photo into IDB.
const boot = await context.newPage();
await boot.setViewportSize({ width: 412, height: 915 });
await boot.goto(url, { waitUntil: "load" });
await boot.evaluate(
	(data) =>
		new Promise((res, rej) => {
			chrome.storage.local.set({ "perch-setup": JSON.stringify(data) }, () =>
				chrome.runtime.lastError ? rej(chrome.runtime.lastError) : res(),
			);
		}),
	seedState(),
);
await boot.reload({ waitUntil: "load" });
await boot.waitForTimeout(1200);
await boot.evaluate(async () => {
	// Generate a photo-like JPEG and store it like the wallpaper service does.
	const c = document.createElement("canvas");
	c.width = 1600;
	c.height = 900;
	const ctx = c.getContext("2d");
	const g = ctx.createLinearGradient(0, 0, 1600, 900);
	g.addColorStop(0, "#243b6b");
	g.addColorStop(0.6, "#7c4a8c");
	g.addColorStop(1, "#e08a4c");
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, 1600, 900);
	for (let i = 0; i < 900; i++) {
		ctx.fillStyle = `rgba(${(Math.random() * 255) | 0},${(Math.random() * 255) | 0},${(Math.random() * 255) | 0},0.08)`;
		ctx.fillRect(Math.random() * 1600, Math.random() * 900, 26, 18);
	}
	const dataUrl = c.toDataURL("image/jpeg", 0.82);
	await new Promise((resolve, reject) => {
		const open = indexedDB.open("perch-db");
		open.onupgradeneeded = () => {
			console.log("unexpected upgrade");
		};
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction("backgrounds", "readwrite");
			tx.objectStore("backgrounds").put(dataUrl, "pexels_probe");
			tx.oncomplete = resolve;
			tx.onerror = () => reject(tx.error);
		};
		open.onerror = () => reject(open.error);
	});
	localStorage.setItem("__probe_photo_bytes", String(dataUrl.length));
});
await boot.reload({ waitUntil: "load" }); // second load: mirrors written from winning state
await boot.waitForTimeout(1500);
const photoBytes = await boot.evaluate(() =>
	localStorage.getItem("__probe_photo_bytes"),
);
await boot.close();

// Measured loads: fresh pages like opening a new tab.
const runs = [];
for (let run = 0; run < 3; run++) {
	const page = await context.newPage();
	await page.setViewportSize({ width: 412, height: 915 });
	await page.addInitScript(INSTRUMENT_SCRIPT);
	await page.addInitScript(RECORDER);
	const session = await context.newCDPSession(page);
	await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	const t0 = Date.now();
	await page.goto(url, { waitUntil: "commit", timeout: 30000 });
	const shots = [];
	for (const waitMs of [80, 200, 350, 600, 1000, 1600, 2400]) {
		await page.waitForTimeout(waitMs);
		const file = path.join(OUT, `${label}-${run}-${shots.length}.png`);
		await page.screenshot({ path: file }).catch(() => {});
		shots.push({ atMs: Date.now() - t0, file: path.basename(file) });
	}
	const flash = await page.evaluate(() => window.__ktabFlash).catch(() => null);
	const bench = await page
		.evaluate(() => {
			const r = window.__ktabBench;
			return r ? { gridReadyAt: r.gridReadyAt, longs: r.longTasks } : null;
		})
		.catch(() => null);
	runs.push({ run, wallMs: Date.now() - t0, flash, bench, shots });
	console.log(
		`run ${run}: paints=${JSON.stringify(flash?.paints)} bg=${JSON.stringify(flash?.bg)} cells=${JSON.stringify(flash?.cells)} longs=${JSON.stringify(flash?.longs)}`,
	);
	await page.close();
}

const result = { label, photoBytes: Number(photoBytes), runs };
const file = path.join(OUT, `${label}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2));
console.log("saved", file);
await context.close();
