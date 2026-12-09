/**
 * Lane-local carousel scrolling (packages/ui/src/lib/carousel-scroll.ts):
 * the compact folder lane scrolls itself with clamped offsets — centering
 * the first/middle/penultimate/last pill never exceeds the lane's own
 * scroll range, so ancestors (the page) are never scrolled.
 *
 * Regression context: scrollIntoView({inline:"center"}) saturated the
 * lane's scrollLeft near the last pills and kept centering against the
 * page, shifting the whole page sideways (dark strip on the edge).
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import {
	centeredCarouselScrollLeft,
	revealCarouselScrollLeft,
	type CarouselScrollGeometry,
} from "../../../packages/ui/src/lib/carousel-scroll";

// Lane: 300px viewport over 900px of content (max scrollLeft 600), pills
// 120px wide. Content-relative lefts: first 0, middle 390, penultimate 660,
// last 780.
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

test("centering clamps at both ends of the lane", () => {
	// First pill: 0 + 60 - 150 < 0 → 0 (as central as the lane allows).
	expect(centeredCarouselScrollLeft(at(0))).toBe(0);
	// Middle pill centers exactly.
	expect(centeredCarouselScrollLeft(at(390))).toBe(300);
	// Penultimate: real centering, still inside the range.
	expect(centeredCarouselScrollLeft(at(660))).toBe(570);
	// Last pill: 780 + 60 - 150 = 690 > max 600 → clamped to 600.
	expect(centeredCarouselScrollLeft(at(780))).toBe(600);
});

test("centering a lane whose content fits never scrolls", () => {
	expect(
		centeredCarouselScrollLeft(at(390, { clientWidth: 900, scrollWidth: 900 })),
	).toBe(0);
	expect(
		centeredCarouselScrollLeft(
			at(390, { clientWidth: 1200, scrollWidth: 900 }),
		),
	).toBe(0);
});

test("centering is relative to the current scrollLeft", () => {
	// Same middle pill, lane already scrolled 300: still lands at 300
	// (target is content-relative, so the result is scrollLeft-independent).
	expect(centeredCarouselScrollLeft(at(390, { scrollLeft: 300 }))).toBe(300);
});

test("reveal only scrolls when the target is actually out of view", () => {
	// Fully visible: no movement.
	expect(revealCarouselScrollLeft(at(100, { targetWidth: 100 }))).toBe(0);
	expect(
		revealCarouselScrollLeft(at(250, { scrollLeft: 200, targetWidth: 100 })),
	).toBe(200);
	// Off the left edge: align its left edge.
	expect(
		revealCarouselScrollLeft(at(50, { scrollLeft: 200, targetWidth: 100 })),
	).toBe(50);
	// Off the right edge: just enough to show its right edge.
	expect(revealCarouselScrollLeft(at(500, { targetWidth: 100 }))).toBe(300);
	// At the very end: clamped to the lane maximum, never beyond.
	expect(revealCarouselScrollLeft(at(850, { targetWidth: 100 }))).toBe(600);
});
