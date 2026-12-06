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
	// Two widget context-menu triggers plus the shelf's ⋯ options button.
	expect(section?.querySelectorAll('[aria-haspopup="menu"]')).toHaveLength(3);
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
	);
	// A full-width shelf stranded the ⋯ control at the viewport edge; hugging
	// the widgets puts it on the last widget's own corner.
	expect(tokens).toMatch(
		/\.speed-dial-widget-section \{[^}]*width: fit-content;/,
	);
	const source = readFileSync(
		new URL("../src/components/newtab/widget-section.tsx", import.meta.url),
		"utf8",
	);
	expect(source).toContain("speed-dial-widget-options absolute top-1");
	expect(source).toContain("right-[calc(var(--speed-dial-content-gutter)+4px)]");
	// Round hover, like every other icon control, plus a resting chip: the
	// control sits on widget artwork, where a bare glyph vanished.
	expect(source).toMatch(/speed-dial-widget-options[^"]*rounded-full/);
	expect(source).toContain("bg-black/35 hover:bg-black/50");
	expect(source).toContain('"bg-foreground/[0.08]');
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
