/**
 * Clock/greeting long-press menu contract.
 *
 * The hero readout carries the four display toggles from Settings > Widgets
 * (24-hour, seconds, date, greeting) through the same nested store actions
 * the settings pane uses — no new settings, no shallow replacements.
 * Behavioral evidence: scripts/bench-clock.mjs (long-press opens, toggles
 * apply to the readout live).
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const source = readFileSync(
	new URL("../src/components/newtab/clock-widget.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

test("readout is wrapped in the shared context menu", () => {
	expect(source).toContain("<ContextMenu>");
	expect(source).toContain(
		"<ContextMenuTrigger>{readout}</ContextMenuTrigger>",
	);
	expect(source).toContain("data-local-context-menu");
	expect(source).toContain("glassMenu(isLiquid, resolvedDark)");
});

test("the four display toggles write through the nested actions", () => {
	expect(source).toContain("updateClock({ format24: checked })");
	expect(source).toContain("updateClock({ showSeconds: checked })");
	expect(source).toContain("updateClock({ dateEnabled: checked })");
	expect(source).toContain("updateGreeting({ enabled: checked })");
	expect(source).toContain("<ContextMenuCheckboxItem");
});

test("format toggles only exist while the clock itself is on", () => {
	// Settings gates 24-hour/seconds behind clock.enabled; the menu mirrors it.
	expect(source).toContain("clockEnabled ? (");
});
