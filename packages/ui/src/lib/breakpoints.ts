/**
 * The product's one breakpoint scale.
 *
 * Before this existed, every surface picked its own width: `product.css` used
 * 900/960/760/560/480, `dial-grid.tsx` cut at `innerWidth <= 900` / `<= 480`
 * and `tab-switcher.ts` at 640, so two neighbouring surfaces could reflow at
 * two different widths and nothing enforced agreement.
 *
 * The scale is small on purpose — four steps, each one a named layout, not a
 * device:
 *
 *   phone    480px  one comfortable card column, rail scrolls, 44px targets
 *   compact  760px  single-column Settings shell, compact toolbar
 *   tablet   900px  tighter gutters, fewer columns
 *   desktop 1024px  the full desktop chrome
 *
 * CSS cannot read custom properties inside a media query, so `product.css`
 * repeats these four numbers. `scripts/verify-breakpoints.test.ts` fails the
 * build if a stylesheet width is not one of them, which is what keeps the two
 * halves of the scale from drifting.
 */
export const BREAKPOINTS = {
	phone: 480,
	compact: 760,
	tablet: 900,
	desktop: 1024,
} as const;

export type BreakpointName = keyof typeof BREAKPOINTS;

/** Every breakpoint width, ascending — the only widths a media query may use. */
export const BREAKPOINT_WIDTHS: readonly number[] = Object.values(BREAKPOINTS);

/**
 * True when `width` sits at or below the named step. Breakpoint media queries
 * are inclusive (`max-width`), so this comparison must be too.
 */
export function isBelowBreakpoint(
	name: BreakpointName,
	width: number,
): boolean {
	return width <= BREAKPOINTS[name];
}

/** The media query string for a step, for `window.matchMedia` consumers. */
export function belowBreakpointQuery(name: BreakpointName): string {
	return `(max-width: ${BREAKPOINTS[name]}px)`;
}

/**
 * The next step above `width`, or null when it is already desktop-wide. Used
 * where behavior needs the *step* rather than a boolean, such as choosing a
 * compact layout tier.
 */
export function breakpointTier(width: number): BreakpointName | null {
	if (width <= BREAKPOINTS.phone) return "phone";
	if (width <= BREAKPOINTS.compact) return "compact";
	if (width <= BREAKPOINTS.tablet) return "tablet";
	if (width <= BREAKPOINTS.desktop) return "desktop";
	return null;
}

/**
 * The narrower `--grid-gap` step product.css swaps in at these two widths, or
 * null while the gap keeps its default. The default itself lives in
 * `apps/extension/src/lib/constants.ts` (`GRID_GAP_PX`) — one owner, so this
 * helper only reports the media-query override and never a second base value.
 */
export function gridGapOverride(width: number): number | null {
	if (width <= BREAKPOINTS.phone) return 12;
	if (width <= BREAKPOINTS.tablet) return 16;
	return null;
}
