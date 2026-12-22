/**
 * Folder-tile icon-mode probe (diagnostic, not a test).
 * Seeds icon mode with: loose Gmail/YouTube Music/ChatGPT/generic cards,
 * folder "Filmes" (same items, favicon null) and folder "DataFav" (same
 * items, favicon = captured data: URL). Dumps per-tile data-icon-source +
 * img host for loose tiles vs folder minis, and screenshots both folders.
 * Run: bun run build && node scripts/bench-folder-icons.mjs [label]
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

const DATA_FAVICON =
	"data:image/svg+xml," +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#888"/><text x="8" y="12" font-size="10" text-anchor="middle" fill="#fff">?</text></svg>',
	);

const TARGETS = [
	{
		id: "drive",
		label: "Drive",
		url: "https://drive.google.com/drive/my-drive",
	},
	{
		id: "gmail",
		label: "Gmail",
		url: "https://mail.google.com/mail/u/0/#inbox",
	},
	{ id: "ytmusic", label: "YouTube Music", url: "https://music.youtube.com/" },
	{ id: "chatgpt", label: "ChatGPT", url: "https://chatgpt.com/" },
	{ id: "generic", label: "Generic", url: "https://example.com/page" },
	// docs.google.com has no exact SVGL item today (live index checked):
	// the probe shows whether it falls through to the google.com parent
	// "G" like drive.google.com did, or its own site glyph wins.
	{ id: "docs", label: "Docs", url: "https://docs.google.com/document/" },
];
const httpFavicon = (url) =>
	`https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`;

function buildSeed() {
	const seed = buildInteractionSeed();
	seed.state.settings.dialLayout = "icon";
	const folders = [
		{ id: "folder-1", name: "Home", order: 0, parentId: null },
		{ id: "filmes", name: "Filmes", order: 1, parentId: "folder-1" },
		{ id: "datafav", name: "DataFav", order: 2, parentId: "folder-1" },
		{ id: "twoitems", name: "Two", order: 3, parentId: "folder-1" },
		{ id: "httpfav", name: "HttpFav", order: 4, parentId: "folder-1" },
	];
	const cards = [];
	const itemOrder = {
		"folder-1": [],
		filmes: [],
		datafav: [],
		twoitems: [],
		httpfav: [],
	};
	let seq = 0;
	const add = (folderId, t, favicon) => {
		seq += 1;
		cards.push({
			id: `card-${seq}`,
			folderId,
			title: t.label,
			url: t.url,
			favicon,
			thumbId: null,
			order: seq,
			titleSource: null,
			origin: "local",
			capturedAt: null,
		});
		itemOrder[folderId].push(`card:card-${seq}`);
	};
	// Loose tiles carry the http(s) S2 favicon a browser import stores.
	for (const t of TARGETS) add("folder-1", t, httpFavicon(t.url));
	for (const t of TARGETS) add("filmes", t, null);
	for (const t of TARGETS) add("datafav", t, DATA_FAVICON);
	for (const t of TARGETS.slice(0, 2)) add("twoitems", t, null);
	for (const t of TARGETS) add("httpfav", t, httpFavicon(t.url));
	seed.state.folders = folders;
	seed.state.cards = cards;
	seed.state.itemOrder = {
		...itemOrder,
		__root__: ["folder:folder-1"],
		"folder-1": [
			`folder:filmes`,
			`folder:datafav`,
			`folder:twoitems`,
			`folder:httpfav`,
			...itemOrder["folder-1"],
		],
	};
	seed.state.activeFolderId = "folder-1";
	return seed;
}

const DUMP_EXPR = `(() => {
  const hostOf = (src) => {
    if (!src) return null;
    try { const u = new URL(src); return u.host + u.pathname.slice(0, 40); } catch { return src.slice(0, 40); }
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r2(r.x), y: r2(r.y), w: r2(r.width), h: r2(r.height) };
  };
  const describe = (app) => {
    const glyph = app?.querySelector("img, svg, .icon-fallback-letter");
    const tile = box(app);
    const g = box(glyph);
    const cs = app ? getComputedStyle(app) : null;
    const svgEl = app?.querySelector("svg");
    return {
      source: app?.getAttribute("data-icon-source"),
      img: hostOf(app?.querySelector("img")?.getAttribute("src")),
      svg: Boolean(svgEl),
      // First bytes of the inline SVG identify the brand art (e.g. the
      // Google "G" paths vs the Drive triangle) without dumping markup.
      svgHead: svgEl ? svgEl.outerHTML.replace(/\\s+/g, " ").slice(0, 600) : null,
      letter: app?.querySelector(".icon-fallback-letter")?.getAttribute("data-letter") ?? null,
      tile,
      glyph: g,
      // Glyph inset as % of the plate side: parity loose <-> mini is the
      // contract (same breathing room at every size).
      glyphPct: tile && g && tile.w ? r2((g.w / tile.w) * 100) : null,
      cornerShape: cs?.cornerShape ?? null,
      borderRadius: cs?.borderRadius ?? null,
    };
  };
  const loose = [...document.querySelectorAll(".dial-icon-item .icon-app-tile")].map(describe);
  const folders = [...document.querySelectorAll(".icon-folder-preview-motion-cell .icon-app-tile")].map(describe);
  const emptyCells = document.querySelectorAll(".icon-folder-preview-empty").length;
  const motionCells = document.querySelectorAll(".icon-folder-preview-motion-cell").length;
  // Folder geometry: the first folder tile's box, the first mini's offset
  // inside it (the card padding), mini size and the gap to the second mini.
  const folderTile = document.querySelector(".icon-folder-tile");
  const ft = box(folderTile);
  const minis = [...document.querySelectorAll(".icon-folder-preview-motion-cell .icon-app-tile")].map(box);
  const first = minis[0];
  const second = minis[1];
  const folderGeometry = ft && first ? {
    tile: ft,
    firstMini: first,
    padX: r2(first.x - ft.x),
    padY: r2(first.y - ft.y),
    padXPct: r2(((first.x - ft.x) / ft.w) * 100),
    miniPct: r2((first.w / ft.w) * 100),
    gapX: second ? r2(second.x - (first.x + first.w)) : null,
    gapXPct: ft && second ? r2(((second.x - (first.x + first.w)) / ft.w) * 100) : null,
    cornerShape: getComputedStyle(folderTile).cornerShape,
  } : null;
  return { loose, folders, emptyCells, motionCells, folderGeometry };
})()`;

async function dump(page) {
	for (let i = 0; i < 10; i += 1) {
		const out = await page.evaluate(DUMP_EXPR);
		const allResolved = [...out.loose, ...out.folders].every((t) => t.source);
		if (allResolved) return out;
		await page.waitForTimeout(800);
	}
	return page.evaluate(DUMP_EXPR);
}

const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, { seed: buildSeed() });
await page.setViewportSize({ width: 900, height: 700 });
await page.waitForTimeout(1500);
const before = await dump(page);
await page.evaluate(() => {
	const el = document.querySelector("[data-speed-dial-scroll]");
	el?.scrollTo({ top: 520 });
});
await page.waitForTimeout(900);
await page.screenshot({
	path: path.join(OUT, `folder-icons-${label}-before.png`),
});
// Clean crop of the first folder tile (Filmes) + its measured geometry.
await page
	.locator(".icon-folder-tile")
	.first()
	.screenshot({ path: path.join(OUT, `folder-tile-${label}.png`) })
	.catch(() => {});
const result = { label, before };

// Folder page: same items as loose tiles — the third surface. The Drive
// verdict and the glyph inset here must match the preview minis.
await page.evaluate(() => {
	document.querySelector("[data-speed-dial-scroll]")?.scrollTo({ top: 0 });
});
await page.waitForTimeout(400);
// The open button sits under the preview grid (z-0), so a synthesized
// click on the element itself is the reliable route into the folder page.
await page
	.evaluate(() => {
		document.querySelector('button[aria-label="Open folder Filmes"]')?.click();
	})
	.catch(() => {});
await page.waitForTimeout(1800);
const folderPageDump = await page.evaluate(DUMP_EXPR).catch(() => null);
result.folderPage = folderPageDump;
// The folder grid starts below the two-section peek — scroll it into
// frame so the screenshot shows the same tiles the dump measured.
await page.evaluate(() => {
	document.querySelector("[data-speed-dial-scroll]")?.scrollTo({ top: 520 });
});
await page.waitForTimeout(700);
await page
	.screenshot({ path: path.join(OUT, `folder-page-${label}.png`) })
	.catch(() => {});
await context.close();

const file = path.join(OUT, `folder-icons-${label}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
console.log(`saved ${file}`);
