/**
 * One breakpoint scale for the whole product.
 *
 * Before this test existed, every surface picked its own width: product.css
 * used 900/960/760/560/640/480, dial-grid cut at `window.innerWidth <= 900`,
 * the tab switcher at 640. Two neighbouring surfaces could reflow at two
 * different widths and nothing noticed.
 *
 * This suite fails the build when a stylesheet width is not on the scale, when
 * the CSS block and the TS module drift, or when a surface goes back to
 * measuring the window instead of its own box.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	BREAKPOINT_WIDTHS,
	BREAKPOINTS,
	belowBreakpointQuery,
	breakpointTier,
	gridGapOverride,
	isBelowBreakpoint,
} from "@ktab/ui/lib/breakpoints";
import { toolbarLayout } from "../src/lib/responsive";

const productCss = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
);
const breakpointSource = readFileSync(
	new URL("../../../packages/ui/src/lib/breakpoints.ts", import.meta.url),
	"utf8",
);
const dialGrid = readFileSync(
	new URL("../src/components/newtab/dial-grid.tsx", import.meta.url),
	"utf8",
);
const navigationToolbar = readFileSync(
	new URL(
		"../src/components/newtab/toolbar/navigation-toolbar.tsx",
		import.meta.url,
	),
	"utf8",
);
const tabSwitcher = readFileSync(
	new URL("../src/lib/tab-switcher.ts", import.meta.url),
	"utf8",
);

/** Every width a stylesheet media query reflows at. */
function cssWidths(source: string): number[] {
	return [...source.matchAll(/@media \(max-width:\s*(\d+)px\)/g)].map((match) =>
		Number.parseInt(match[1] as string, 10),
	);
}

/**
 * Source without its comments. A guardrail that greps for `window.innerWidth`
 * would otherwise fail on the very comment that explains why it is gone.
 */
function stripComments(source: string): string {
	return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

test("the scale is four ascending steps and each one is a layout, not a device", () => {
	expect(BREAKPOINT_WIDTHS).toEqual([480, 760, 900, 1024]);
	expect([...BREAKPOINT_WIDTHS].sort((a, b) => a - b)).toEqual(
		BREAKPOINT_WIDTHS,
	);
	for (const width of BREAKPOINT_WIDTHS) {
		expect(Number.isInteger(width)).toBe(true);
	}
});

test("breakpoint comparisons are inclusive, exactly like max-width", () => {
	expect(isBelowBreakpoint("compact", BREAKPOINTS.compact)).toBe(true);
	expect(isBelowBreakpoint("compact", BREAKPOINTS.compact + 1)).toBe(false);
	expect(isBelowBreakpoint("compact", BREAKPOINTS.compact - 1)).toBe(true);
	expect(belowBreakpointQuery("phone")).toBe("(max-width: 480px)");
	expect(breakpointTier(360)).toBe("phone");
	expect(breakpointTier(760)).toBe("compact");
	expect(breakpointTier(900)).toBe("tablet");
	expect(breakpointTier(1024)).toBe("desktop");
	expect(breakpointTier(1440)).toBeNull();
});

test("no stylesheet reflows at a width outside the scale", () => {
	const widths = cssWidths(productCss);
	expect(widths.length).toBeGreaterThan(0);
	const offScale = widths.filter((width) => !BREAKPOINT_WIDTHS.includes(width));
	expect(offScale).toEqual([]);
});

test("the stylesheet documents the same block the module exports", () => {
	// The CSS cannot read custom properties inside a media query, so the two
	// halves of the scale are written twice. This is the assertion that keeps
	// them from drifting: each module step appears in the CSS comment block.
	for (const name of Object.keys(BREAKPOINTS) as (keyof typeof BREAKPOINTS)[]) {
		const width = BREAKPOINTS[name];
		expect(productCss).toMatch(new RegExp(`${name}\\s+${width}px`, "i"));
	}
	expect(breakpointSource).toContain("verify-breakpoints.test.ts");
});

test("the grid gap override mirrors the stylesheet's own steps", () => {
	// --grid-gap is 12px at the phone step, 16px at the tablet step and keeps
	// its default above that. The TS mirror only ever reports the override.
	expect(gridGapOverride(BREAKPOINTS.phone)).toBe(12);
	expect(gridGapOverride(BREAKPOINTS.phone + 1)).toBe(16);
	expect(gridGapOverride(BREAKPOINTS.tablet)).toBe(16);
	expect(gridGapOverride(BREAKPOINTS.tablet + 1)).toBeNull();
	expect(productCss).toMatch(/--grid-gap:\s*12px/);
	expect(productCss).toMatch(/--grid-gap:\s*16px/);
});

test("the grid reflows on its measured box, never on the window", () => {
	// A phone-width window with a wide stage and a desktop-width window with a
	// squeezed stage must not resolve the same column count.
	const code = stripComments(dialGrid);
	expect(code).not.toContain("window.innerWidth");
	// The measured box is the wrap's CONTENT lane, not the grid's own rendered
	// width: fit/non-fit changes the grid's width (margin-inline: auto cancels
	// the negative margins), and feeding that back into the compact tier made
	// the grid oscillate at the 760px breakpoint.
	expect(code).toContain("useMeasuredWidth<HTMLElement>");
	expect(code).toContain("contentBox: true");
	// The section ref is merged with the background droppable's ref; the
	// measurement still owns the element through wrapRef.current.
	expect(code).toContain("ref={setSectionRefs}");
	expect(code).toContain("wrapRef.current = el");
	expect(code).toContain("gridGapOverride(containerWidth");
	// The measurement feeds the pre-measurement fallback too, so the first
	// painted frame already has the right column count.
	expect(code).toMatch(/initialGridMetrics\(\s*containerWidth,/);
});

test("the toolbar's compact tier hugs its lanes below 760", () => {
	const code = stripComments(navigationToolbar);
	expect(code).not.toContain("window.innerWidth");
	expect(code).toContain("useMeasuredWidth<HTMLElement>");
	expect(code).toContain("toolbarLayout(navWidth");

	const spacious = toolbarLayout(1280);
	expect(spacious.compact).toBe(false);
	expect(spacious.showContextualTitle).toBe(true);
	expect(spacious.showAddInLane).toBe(true);
	// The desktop lanes are the reserved ones: the tab lane keeps double weight.
	expect(spacious.columns).toContain("minmax(5rem,1fr)");

	const compact = toolbarLayout(BREAKPOINTS.compact);
	expect(compact.compact).toBe(true);
	// Both side lanes collapse: there is no history group on this tier and
	// the Search/Settings cluster floats at the bottom-right instead of
	// reserving the right lane, so the folder lane scrolls full width.
	expect(compact.columns).toBe("0 minmax(0,1fr) 0");
	// The contextual folder name duplicates the active pill: drop it first.
	expect(compact.showContextualTitle).toBe(false);
	// The inline "+" stays: the measured overflow already budgets for it, and
	// hiding it left no toolbar way to create a root folder once tabs fit.
	expect(compact.showAddInLane).toBe(true);
	expect(compact.tabMaxWidth).toBeLessThan(spacious.tabMaxWidth);
	expect(toolbarLayout(BREAKPOINTS.compact + 1).compact).toBe(false);
});

test("the tab switcher's compact query is on the scale", () => {
	expect(tabSwitcher).toMatch(
		/@media\(max-width:\$\{BREAKPOINTS\.compact\}px\)/,
	);
	expect(tabSwitcher).not.toMatch(/@media\(max-width:640px\)/);
});
