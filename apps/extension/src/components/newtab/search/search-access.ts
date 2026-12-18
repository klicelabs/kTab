import { isHistoryEditableTarget } from "../../../lib/history";
import { TWO_SECTION_TOOLBAR_HEIGHT_PX } from "../../../lib/two-section";
import type { SearchSettings } from "../../../types";

/**
 * Mobile stuck-search lock point: the main bar becomes the fixed top bar
 * (above the folder chips, Google-Maps style) once its in-flow slot's top
 * reaches this many px from the frame top. Engaging exactly there makes the
 * handoff seamless — the bar's natural position and its fixed position
 * coincide — so there is no pop in either direction.
 */
export const MOBILE_SEARCH_STUCK_TOP_PX = 8;

/** Air between a stuck bar and the chrome edge it parks against. */
export const SEARCH_STUCK_GAP_PX = 4;

/**
 * Bottom edge of the folder-tab pill inside the 56px app toolbar: the pill
 * sits centered with a 10px inset, so its visible bottom is 46px.
 */
export const DESKTOP_FOLDER_TABS_BOTTOM_PX =
	TWO_SECTION_TOOLBAR_HEIGHT_PX - 10;

/**
 * Visible air above and below the parked desktop search: from the folder-tab
 * pill's bottom edge to the search, and from the search to the first grid row.
 * Both sides use this same value so the search stays centered in its lane.
 */
export const DESKTOP_SEARCH_STUCK_GAP_PX = 44;

/**
 * Desktop two-section lock point: folder-tab pill bottom + the shared gap.
 * Engaging at this top keeps the fixed handoff seamless; the stage clearance
 * reserves the same gap below the search before the first grid row.
 */
export const DESKTOP_SEARCH_STUCK_TOP_PX =
	DESKTOP_FOLDER_TABS_BOTTOM_PX + DESKTOP_SEARCH_STUCK_GAP_PX;

/**
 * How the stuck search presents for the current layout:
 *   - "top": classic mobile and two-section compact (phone/tablet) — the
 *     fixed top bar above the glided folder chips;
 *   - "under-navbar": two-section desktop — the search parks right below the
 *     navbar at its hero width while the grid sits at its top, then hands off
 *     to the compact search segment beside Settings once the grid scrolls;
 *   - "none": classic desktop — the search simply scrolls away with the page.
 */
export type SearchStuckPresentation = "top" | "under-navbar" | "none";

export function searchStuckPresentation(input: {
	twoSectionLayout: boolean;
	compactViewport: boolean;
	twoSectionCompact: boolean;
}): SearchStuckPresentation {
	if (input.twoSectionLayout) {
		return input.twoSectionCompact ? "top" : "under-navbar";
	}
	return input.compactViewport ? "top" : "none";
}

export function searchStuckLockTopPx(
	presentation: SearchStuckPresentation,
): number {
	return presentation === "under-navbar"
		? DESKTOP_SEARCH_STUCK_TOP_PX
		: MOBILE_SEARCH_STUCK_TOP_PX;
}

/**
 * Whether the main search bar has scrolled to its stuck lock point.
 * A disabled/hidden bar (no laid-out anchor) never sticks.
 */
export function isSearchStuck(input: {
	enabled: boolean;
	anchorTop: number;
	anchorHeight: number;
	lockTopPx: number;
}): boolean {
	return (
		input.enabled &&
		input.anchorHeight > 0 &&
		input.anchorTop <= input.lockTopPx
	);
}

/** Compact/top lock-point helper kept for the mobile contract tests. */
export function isMobileSearchStuck(input: {
	enabled: boolean;
	anchorTop: number;
	anchorHeight: number;
}): boolean {
	return isSearchStuck({
		...input,
		lockTopPx: MOBILE_SEARCH_STUCK_TOP_PX,
	});
}

export function searchAccess(
	settings: Pick<SearchSettings, "enabled" | "quickAccessEnabled">,
	barOffscreen = false,
) {
	return {
		available: settings.enabled || settings.quickAccessEnabled,
		showBar: settings.enabled,
		showToolbar:
			settings.quickAccessEnabled && (!settings.enabled || barOffscreen),
		shortcutEnabled: settings.quickAccessEnabled,
	};
}

/** Disabled access leaves the browser's shortcut untouched. */
export function bindSearchShortcut(
	document: Document,
	enabled: boolean,
	onOpen: () => void,
): () => void {
	if (!enabled) return () => {};
	const handleKey = (event: KeyboardEvent) => {
		if (
			event.defaultPrevented ||
			event.isComposing ||
			event.altKey ||
			!(event.metaKey || event.ctrlKey) ||
			event.key.toLowerCase() !== "k" ||
			isHistoryEditableTarget(event.target)
		)
			return;
		event.preventDefault();
		onOpen();
	};
	document.addEventListener("keydown", handleKey);
	return () => document.removeEventListener("keydown", handleKey);
}
