/**
 * Lane-local edge reveal (packages/ui/src/lib/carousel-scroll.ts): the compact
 * folder lane scrolls itself the minimum needed to show the active pill,
 * flush against the edge it crossed — never centered, never past the lane's
 * own scroll range, so ancestors (the page) are never scrolled.
 *
 * Regression context: scrollIntoView({inline:"center"}) saturated the lane's
 * scrollLeft near the last pills and kept centering against the page,
 * shifting the whole page sideways (dark strip on the edge); the follow-up
 * center reveal then dragged the lane back to middle on every swipe. The
 * contract is now Vivaldi-style edge stickiness.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import {
	revealCarouselScrollLeft,
	type CarouselScrollGeometry,
} from "../../../packages/ui/src/lib/carousel-scroll";

// Lane: 300px viewport over 900px of content (max scrollLeft 600), pills
// 120px wide. Content-relative lefts: first 0, second 130, middle 390,
// penultimate 660, last 780.
const lane = { clientWidth: 300, scrollWidth: 900 } as const;
const at = (
	targetLeft: number,
	overrides: Partial<CarouselScrollGeometry> = {},
): CarouselScrollGeometry => ({
	scrollLeft: 0,
	...lane,
	targetLeft,
	targetWidth: 120,
	...overrides,
});

test("first pill at scrollLeft 0 never moves the lane", () => {
	expect(revealCarouselScrollLeft(at(0))).toBe(0);
});

test("paging right parks each newly revealed pill flush at the right edge", () => {
	// Middle pill (390..510) crosses the right edge from 0: 510 - 300.
	expect(revealCarouselScrollLeft(at(390))).toBe(210);
	// Penultimate (660..780) from there: 780 - 300.
	expect(revealCarouselScrollLeft(at(660, { scrollLeft: 210 }))).toBe(480);
	// Last pill (780..900): 900 - 300 = the lane maximum, flush right.
	expect(revealCarouselScrollLeft(at(780, { scrollLeft: 480 }))).toBe(600);
});

test("paging back parks the pill flush at the left edge", () => {
	// From the far right end, the middle pill is off the left edge.
	expect(revealCarouselScrollLeft(at(390, { scrollLeft: 600 }))).toBe(390);
	// Second pill from the middle: flush left again.
	expect(revealCarouselScrollLeft(at(130, { scrollLeft: 390 }))).toBe(130);
	// First pill: flush left at the lane start (clamped, never negative).
	expect(revealCarouselScrollLeft(at(0, { scrollLeft: 130 }))).toBe(0);
});

test("an already fully visible pill never moves the lane", () => {
	// Middle pill already inside [200, 500].
	expect(revealCarouselScrollLeft(at(250, { scrollLeft: 200 }))).toBe(200);
	// Visible after a tap/swipe that stayed inside the current window.
	expect(revealCarouselScrollLeft(at(660, { scrollLeft: 600 }))).toBe(600);
});

test("a lane whose content fits never scrolls", () => {
	expect(
		revealCarouselScrollLeft(at(390, { clientWidth: 900, scrollWidth: 900 })),
	).toBe(0);
	expect(
		revealCarouselScrollLeft(
			at(390, { clientWidth: 1200, scrollWidth: 900 }),
		),
	).toBe(0);
});

test("reveal is clamped to the lane range at both ends", () => {
	// Target wider than the lane can ever show past the max: saturates at max.
	expect(revealCarouselScrollLeft(at(850, { targetWidth: 100 }))).toBe(600);
	// Target left of the lane start (defensive geometry): clamps to 0.
	expect(revealCarouselScrollLeft(at(-40, { scrollLeft: 100 }))).toBe(0);
});
