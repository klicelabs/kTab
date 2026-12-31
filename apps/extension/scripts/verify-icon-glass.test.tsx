import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GlassSurface } from "../src/components/newtab/toolbar/glass-surface";

test("a dense Icon surfaces grid renders one lib surface per tile, no masked rim", () => {
	const { document } = parseHTML(
		renderToStaticMarkup(
			createElement(
				"div",
				null,
				Array.from({ length: 113 }, (_, key) =>
					createElement(
						GlassSurface,
						{ key, variant: "tile", className: "icon-glass-tile" },
						`App ${key}`,
					),
				),
			),
		),
	);
	// Every tile is a lib surface element (registered at runtime; offscreen ones
	// are culled by the lib itself). No CSS masked rim, no pre-live gating.
	expect(document.querySelectorAll('[data-glass-role="tile"]')).toHaveLength(
		113,
	);
	expect(document.querySelectorAll("[data-glass-backdrop]")).toHaveLength(0);
	expect(document.querySelectorAll('[style*="mask:"]')).toHaveLength(0);
});

test("hero glass is a single lib surface: no masked CSS rim span", () => {
	const { document } = parseHTML(
		renderToStaticMarkup(
			createElement(GlassSurface, { variant: "hero" }, "Search"),
		),
	);
	expect(document.querySelectorAll('[data-glass-role="hero"]')).toHaveLength(1);
	// The old glasscn hairline rim was a masked span; the lib draws its own rim.
	expect(document.querySelectorAll('[style*="mask:"]')).toHaveLength(0);
	expect(document.querySelectorAll('[style*="mask"]')).toHaveLength(0);
});
