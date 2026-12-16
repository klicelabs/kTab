/**
 * Folder geometry parity (Icon and Card modes): a folder tile occupies the
 * same box as an app icon / bookmark card, its labels share the exact same
 * typography, and the 3×3 mosaic inset is tuned optically (padding, never a
 * bigger tile). Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const productCss = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const folderTileSource = readFileSync(
	new URL("../../../packages/ui/src/product/folder-tile.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const cardTileSource = readFileSync(
	new URL("../../../packages/ui/src/product/card-tile.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const iconAppTileSource = readFileSync(
	new URL("../src/components/newtab/icon-app-tile.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const iconModeTileSource = readFileSync(
	new URL("../src/components/newtab/icon-mode-tile.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

function cssBlock(selector: string): string {
	const start = productCss.indexOf(`${selector} {`);
	expect(start).toBeGreaterThan(-1);
	const end = productCss.indexOf("}", start);
	return productCss.slice(start, end);
}

test("the folder tile box equals the app icon box in Icon mode", () => {
	const folder = cssBlock(".icon-folder-tile");
	expect(folder).toContain("width: var(--icon-size);");
	expect(folder).toContain("height: var(--icon-size);");
	// The app tile sizes itself with the same token (utility in TSX).
	expect(iconAppTileSource).toContain("size-[var(--icon-size)]");
});

test("the 3×3 mosaic inset is an optical ratio of the icon, not extra size", () => {
	const folder = cssBlock(".icon-folder-tile");
	// macOS folder proportions (Utilities reference): the mini is a fifth of
	// the tile, inset by a ~13% card padding with a ~7% gap between minis —
	// the grid sits INSET in the tile face like apps inside a macOS folder,
	// never skin-tight against the silhouette. Derived mini:
	// (1 − 2·0.13 − 2·0.07) / 3 = 0.20 of --icon-size.
	expect(folder).toContain("--icon-folder-pad: calc(var(--icon-size) * 0.13);");
	expect(folder).toContain("--icon-folder-gap: calc(var(--icon-size) * 0.07);");
	const pad = Number(folder.match(/--icon-folder-pad: calc\(var\(--icon-size\) \* ([\d.]+)\)/)?.[1]);
	const gap = Number(folder.match(/--icon-folder-gap: calc\(var\(--icon-size\) \* ([\d.]+)\)/)?.[1]);
	expect((1 - 2 * pad - 2 * gap) / 3).toBeCloseTo(0.2, 6);
	// The tile never grows beyond the icon slot.
	expect(folder).not.toMatch(/width:\s*calc/);
});

test("folder and bookmark icon cells share one outer layout rule", () => {
	// One merged rule: identical gap and padding, so folder and app labels
	// sit at exactly the same height in icon mode.
	expect(productCss).toContain(
		".icon-bookmark-layout,\n.icon-folder-layout {",
	);
	const merged = cssBlock(".icon-bookmark-layout,\n.icon-folder-layout");
	expect(merged).toContain("padding: 6px 2px;");
	expect(merged).toContain("gap: var(--icon-label-gap);");
	// No diverging per-layout padding rule remains: the folder selector opens
	// a block only as the merged rule's tail, and the bookmark selector only
	// as the merged rule's head (plus one shared :has override).
	expect(productCss.split(".icon-folder-layout {").length - 1).toBe(1);
	expect(productCss.split(".icon-bookmark-layout {").length - 1).toBe(0);
	expect(
		productCss.split(".icon-bookmark-layout:has(.icon-glass-tile),").length - 1,
	).toBe(1);
});

test("folder and app labels use the same .icon-label typography", () => {
	expect(folderTileSource).toContain('"icon-label"');
	expect(iconModeTileSource).toContain('"icon-label"');
	const label = cssBlock(".icon-label");
	expect(label).toContain("font-size: 12px;");
	expect(label).toContain("font-weight: 500;");
	// Tier overrides stay the single source for small/large sizes.
	expect(productCss).toMatch(
		/\.dial-grid\[data-layout="icon"\]\[data-tile="small"\] \.icon-label \{[^}]*font-size: 11px;/,
	);
	expect(productCss).toMatch(
		/\.dial-grid\[data-layout="icon"\]\[data-tile="large"\] \.icon-label \{[^}]*font-size: 13px;/,
	);
});

test("the folder card mosaic is inset from the card silhouette", () => {
	// Card mode: the mosaic keeps the same 6px rhythm it uses between its own
	// thumbs, so the four mini tiles read as a set inside the folder instead
	// of touching the card edge. (A bookmark thumbnail is one edge-to-edge
	// image; a folder holds four surfaces.)
	expect(folderTileSource).toContain('"relative min-h-0 flex-1 overflow-hidden p-1.5"');
	expect(folderTileSource).toContain("grid-cols-2 grid-rows-2 gap-1.5");
});

test("folder card titles share the bookmark card footer typography", () => {
	// The bookmark footer title is <span class="title …">; the folder footer
	// must use the same class (color/shadow contract in the fade variant).
	expect(cardTileSource).toContain('"title truncate font-medium text-[11px]"');
	expect(folderTileSource).toContain(
		'"title min-w-0 flex-1 truncate text-left font-medium text-[11px]"',
	);
});
