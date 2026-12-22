import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WidgetSection } from "../src/components/newtab/widget-section";
import { moveWidget, normalizeWidgetOrder } from "../src/lib/widget-order";

test("widget shelf follows the saved order and wraps enabled items", () => {
	const { document } = parseHTML(
		renderToStaticMarkup(
			createElement(WidgetSection, {
				placement: "shelf",
				items: [
					{
						id: "weather",
						content: createElement("div", { "data-widget": "weather" }, "22°C"),
					},
					{
						id: "music",
						content: createElement("div", { "data-widget": "music" }, "Music"),
					},
					{
						id: "market",
						content: createElement(
							"div",
							{ "data-widget": "market" },
							"Market",
						),
					},
					{
						id: "github",
						content: createElement(
							"div",
							{ "data-widget": "github" },
							"GitHub",
						),
					},
				],
			}),
		),
	);

	const section = document.querySelector('[aria-label="Widgets"]');
	expect(section).not.toBeNull();
	expect(section?.classList.contains("speed-dial-widget-section")).toBe(true);
	// First-run defaults: the compact weather + music pair render; market and
	// GitHub stay opt-in.
	expect(section?.querySelectorAll(".speed-dial-widget-slot")).toHaveLength(2);
	expect(section?.querySelector('[data-widget="music"]')?.textContent).toBe(
		"Music",
	);
	expect(section?.querySelector('[data-widget="weather"]')).not.toBeNull();
	expect(section?.querySelector('[data-widget="market"]')).toBeNull();
	expect(section?.querySelector('[data-widget="github"]')).toBeNull();
	expect(
		Array.from(section?.querySelectorAll("[data-widget-slot-id]") ?? []).map(
			(slot) => slot.getAttribute("data-widget-slot-id"),
		),
	).toEqual(["weather", "music"]);
	expect(
		section?.querySelector('[data-widget-slot-id="music"]'),
	).not.toBeNull();
	expect(
		section?.querySelector('[aria-label^="Move Music widget"]'),
	).not.toBeNull();
	expect(section?.querySelector('[aria-label^="Reorder Music"]')).toBeNull();
	// Two widget context-menu triggers; the options control is a dialog trigger
	// that lives inside the last widget's slot. The slots are role="group"
	// surfaces, so the trigger stamps no aria-haspopup/aria-expanded on them
	// (axe aria-allowed-attr); data-local-context-menu marks the triggers.
	expect(
		section?.querySelectorAll(
			'[data-widget-slot-id][data-local-context-menu="true"]',
		),
	).toHaveLength(2);
	for (const slot of section?.querySelectorAll("[data-widget-slot-id]") ??
		[]) {
		expect(slot.getAttribute("aria-expanded")).toBeNull();
		expect(slot.getAttribute("aria-haspopup")).toBeNull();
	}
	const lastSlot = section?.querySelector('[data-widget-slot-id="music"]');
	expect(lastSlot?.querySelector('button[aria-label="Widget options"]')).not.toBeNull();
	expect(
		lastSlot
			?.querySelector('button[aria-label="Widget options"]')
			?.getAttribute("aria-haspopup"),
	).toBe("dialog");
	expect(
		section
			?.querySelector('[data-widget-slot-id="music"]')
			?.getAttribute("draggable"),
	).toBeNull();
	expect(
		section
			?.querySelector('[data-widget-slot-id="music"]')
			?.getAttribute("data-local-context-menu"),
	).toBe("true");
});

test("the shelf hugs its widgets and the options button rides the last one", () => {
	const tokens = readFileSync(
		new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
		"utf8",
	).replace(/\r\n/g, "\n");
	// A full-width shelf stranded the ⋯ control at the viewport edge; hugging
	// the widgets puts it on the last widget's own corner.
	expect(tokens).toMatch(
		/\.speed-dial-widget-section \{[^}]*width: fit-content;/,
	);
	const source = readFileSync(
		new URL("../src/components/newtab/widget-section.tsx", import.meta.url),
		"utf8",
	).replace(/\r\n/g, "\n");
	// The control is anchored inside the last widget's slot and floats fully
	// above its top-right corner, so it tracks the last widget whatever the
	// wrapped row widths are.
	expect(source).toContain("speed-dial-widget-options");
	expect(source).toContain("-translate-y-[calc(100%+0.5rem)]");
	// Round hover shape, like every other icon control — but always visible as
	// a bare glyph: no resting chip behind the dots.
	expect(source).toMatch(/speed-dial-widget-options[^"]*rounded-full/);
	expect(source).not.toContain("bg-black/35");
	// The menu is the beui morph popover, not the plain Base UI dropdown.
	expect(source).toContain("MorphPopover");
	expect(source).not.toContain("DropdownMenu");
});

test("widget shelf is absent until it has visible content", () => {
	const { document } = parseHTML(
		renderToStaticMarkup(createElement(WidgetSection, { placement: "shelf", items: [] })),
	);

	expect(document.querySelector('[aria-label="Widgets"]')).toBeNull();
});

test("widget order repairs invalid entries and moves items consistently", () => {
	expect(normalizeWidgetOrder(["music", "music", "unknown", "market"])).toEqual(
		["music", "market", "weather", "github"],
	);
	expect(
		moveWidget(
			["weather", "music", "market", "github"],
			"weather",
			"market",
			true,
		),
	).toEqual(["music", "market", "weather", "github"]);
});
