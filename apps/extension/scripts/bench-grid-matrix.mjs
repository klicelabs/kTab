/**
 * Grid matrix probe (diagnostic): tileSize × dialLayout × viewport × item
 * count — reports columns, cell size, overlaps, visibility at first paint
 * and after settle. Screenshot per cell of the matrix.
 * Run: bun run build && node scripts/bench-grid-matrix.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension, openNewtab } from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results", "gridmatrix");
fs.mkdirSync(OUT, { recursive: true });

function seed({ tileSize, dialLayout, cardAspect, count }) {
	const folders = [
		{ id: "folder-1", name: "Folder 1", order: 0, parentId: null },
		{ id: "folder-2", name: "Folder 2", order: 1, parentId: null },
	];
	const itemOrder = {
		__root__: ["folder:folder-1", "folder:folder-2"],
		"folder-1": [],
		"folder-2": [],
	};
	const cards = [];
	let seq = 0;
	const add = (fid, n) => {
		for (let c = 0; c < n; c += 1) {
			seq += 1;
			cards.push({
				id: `card-${seq}`,
				folderId: fid,
				title: `Bookmark ${seq}`,
				url: `https://example.com/${seq}`,
				favicon: null,
				thumbId: null,
				order: c,
				titleSource: null,
				origin: "local",
				capturedAt: null,
			});
			itemOrder[fid].push(`card:card-${seq}`);
		}
	};
	add("folder-1", count);
	add("folder-2", 6);
	return {
		state: {
			folders,
			cards,
			itemOrder,
			activeFolderId: "folder-1",
			settings: {
				tileSize,
				maxColumns: 7,
				showTitle: true,
				showDeleteButton: false,
				openInNewTab: true,
				dialLayout,
				cardAspect,
				gridFit: false,
				iconShowLabel: true,
				defaultTitleSource: null,
				thumbnailCapture: { enabled: false, delayMs: 1200 },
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
					pexelsFrequency: "daily",
					pexelsPreviousFrequency: null,
					pexelsLastFetched: null,
					pexelsLastPeriod: null,
					pexelsImageId: null,
				},
				clock: {
					enabled: false,
					dateEnabled: true,
					format24: true,
					showSeconds: false,
					size: 72,
					dateSize: 16,
					timezone: "auto",
				},
				greeting: { enabled: false, name: "", size: 28 },
				search: {
					enabled: true,
					engine: "https://duckduckgo.com/?q=%s",
					placeholder: "Search",
					iconMode: "search",
					width: 560,
				},
				quickLinks: {
					enabled: true,
					items: Array.from({ length: 6 }, (_, i) => ({
						id: `ql-${i}`,
						label: `Site ${i + 1}`,
						url: `https://example${i}.com/`,
					})),
				},
				appearanceMode: "liquid",
				colorScheme: "dark",
				accentColor: "blue",
				glassIntensity: 60,
			},
		},
		version: 0,
	};
}

const MEASURE_FN = () => {
	const cells = [...document.querySelectorAll("[data-marquee-id]")].map(
		(el) => {
			const r = el.getBoundingClientRect();
			return {
				id: el.getAttribute("data-marquee-id"),
				x: Math.round(r.x),
				y: Math.round(r.y),
				w: Math.round(r.width),
				h: Math.round(r.height),
			};
		},
	);
	// Only count cells inside the visible current slide (pager neighbours are offscreen).
	const stage = document.querySelector("[data-folder-pager-stage]");
	const sr = stage?.getBoundingClientRect();
	const visible = cells.filter(
		(c) =>
			sr &&
			c.x >= sr.left - 4 &&
			c.x < sr.right &&
			c.y >= sr.top - 4 &&
			c.y < sr.bottom + sr.height,
	);
	const overlaps = [];
	for (let i = 0; i < visible.length; i++) {
		for (let j = i + 1; j < visible.length; j++) {
			const a = visible[i];
			const b = visible[j];
			const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
			const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
			if (ox > 4 && oy > 4) overlaps.push(`${a.id}x${b.id}:${ox}x${oy}`);
		}
	}
	const cols = new Set(
		visible.filter((c) => c.y === visible[0]?.y).map((c) => c.x),
	).size;
	const stageH = sr ? Math.round(sr.height) : null;
	return {
		total: cells.length,
		visible: visible.length,
		cols,
		overlaps: overlaps.slice(0, 4),
		stageH,
		first: visible.slice(0, 3),
	};
};

const results = [];
const widths = [360, 412, 430];
const combos = [];
for (const tileSize of ["small", "medium", "large"]) {
	combos.push({
		tileSize,
		dialLayout: "card",
		cardAspect: "horizontal",
		count: 24,
	});
	combos.push({
		tileSize,
		dialLayout: "card",
		cardAspect: "vertical",
		count: 24,
	});
}
combos.push({
	tileSize: "medium",
	dialLayout: "icon",
	cardAspect: "vertical",
	count: 24,
});
combos.push({
	tileSize: "medium",
	dialLayout: "card",
	cardAspect: "vertical",
	count: 300,
});

for (const width of widths) {
	for (const combo of combos) {
		const name = `${combo.dialLayout}-${combo.tileSize}-${combo.cardAspect}-${combo.count}`;
		const { context, extensionId } = await launchExtension({ headless: true });
		const page = await openNewtab(context, extensionId, { seed: seed(combo) });
		await page.setViewportSize({ width, height: 900 });
		const session = await context.newCDPSession(page);
		await session.send("Emulation.setDeviceMetricsOverride", {
			width,
			height: 900,
			deviceScaleFactor: 2.6,
			mobile: true,
		});
		await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
		await page.reload({ waitUntil: "load" });
		await page.waitForTimeout(600);
		const early = await page.evaluate(MEASURE_FN).catch(() => null);
		await page.waitForTimeout(2400);
		const settled = await page.evaluate(MEASURE_FN).catch(() => null);
		const file = `${label}-${width}-${name}.png`;
		await page.screenshot({ path: path.join(OUT, file) }).catch(() => {});
		const row = { width, combo: name, early, settled, shot: file };
		results.push(row);
		console.log(
			`[${width} ${name}] early(cols=${early?.cols} vis=${early?.visible}/${early?.total} ov=${early?.overlaps?.length}) settled(cols=${settled?.cols} vis=${settled?.visible}/${settled?.total} ov=${JSON.stringify(settled?.overlaps)} stageH=${settled?.stageH})`,
		);
		await context.close().catch(() => {});
	}
}
const outFile = path.join(OUT, `${label}.json`);
fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
console.log("saved", outFile);
