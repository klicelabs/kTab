/**
 * Whole-item selection toggle contract.
 *
 * With selection active, a plain pointer click/tap anywhere on a grid item
 * toggles it (cards mirror the folder-tile rule that already existed); the
 * checkbox remains the visual indicator and still toggles on its own.
 * Outside selection mode a plain click still follows the link, modifier
 * clicks still enter selection, and keyboard Enter (detail 0) still
 * navigates. Both layouts share the handler through DialCard.
 * Behavioral evidence: scripts/bench-selection-toggle.mjs (card + icon
 * modes: enter -> body tap adds -> body tap removes; outside tap opens).
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const grid = readFileSync(
	new URL("../src/components/newtab/dial-grid.tsx", import.meta.url),
	"utf8",
)
	.replace(/\r\n/g, "\n")
	.replace(/\s+/g, " ");
const card = readFileSync(
	new URL("../src/components/newtab/dial-card.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

test("cards toggle on plain click while selection is active, like folders", () => {
	// Same selection-active condition in both handlers.
	expect(grid).toContain("useSelectionStore.getState().scope !== null");
	const cardHandler = grid.slice(
		grid.indexOf("function handleCardClick"),
		grid.indexOf("function handleFolderClick"),
	);
	expect(cardHandler).toContain("handleSelect(e, id)");
	expect(cardHandler).toContain("e.preventDefault()");
});

test("outside selection mode a plain card click still navigates", () => {
	const cardHandler = grid.slice(
		grid.indexOf("function handleCardClick"),
		grid.indexOf("function handleFolderClick"),
	);
	// The toggle branch is gated on modifiers OR an active scope; with
	// neither, execution falls through to the link's default navigation.
	expect(cardHandler).toContain("e.metaKey || e.ctrlKey || e.shiftKey ||");
	// Keyboard Enter (detail 0, no modifiers) keeps navigating.
	expect(cardHandler).toContain("e.detail === 0");
});

test("checkbox remains the selection indicator for cards in both layouts", () => {
	expect(card).toContain("<SelectionCheckbox");
	expect(card).toContain("checked={isSelected}");
	expect(card).toContain("onSelect={onSelect}");
});

const tray = readFileSync(
	new URL("../src/components/newtab/selection-tray.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

test("selection tray previews use the grid's resolved app icon", () => {
	// Same IconAppTile resolution as grid tiles (macOSicons/site/SVGL ladder),
	// never a generic globe + raw favicon derivation.
	expect(tray).toContain("<IconAppTile");
	expect(tray).toContain("url={card.url}");
	expect(tray).not.toContain('name="globe"');
});

test("bookmark card footer keeps its favicon treatment (untouched)", () => {
	expect(card).toContain(
		"const faviconSrc = card.favicon || faviconUrl(card.url);",
	);
});
