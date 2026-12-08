import type { SettingsPaneId } from "./settings-types";

/**
 * The compact Settings route: the grouped list is the root, a pane is one
 * subpage. Desktop keeps its sidebar + content columns and never reads this.
 *
 * The route is deliberately two states, not one per pane: which pane a
 * subpage shows is the pane history's job (`navigation`), so the route can
 * never disagree with the content below it.
 */
export type SettingsMobileRoute = "list" | "pane";

/** The root route, spelled once so no call site invents a variant. */
export const SETTINGS_MOBILE_LIST_ROUTE: SettingsMobileRoute = "list";

/** Where Back goes from the current route. */
export type SettingsMobileBackTarget = "previous-pane" | "list" | "close";

/**
 * One level up, iOS-style: a subpage that has a previous pane behind it walks
 * back through the pane history, a root subpage returns to the list, and Back
 * from the list closes Settings.
 */
export function settingsMobileBackTarget(
	route: SettingsMobileRoute,
	canStepBack: boolean,
): SettingsMobileBackTarget {
	if (route === "list") return "close";
	return canStepBack ? "previous-pane" : "list";
}

/**
 * Push one history entry so the browser's Back button and the sheet's Back
 * button are the same gesture. Guarded: a non-browser test harness, a sandbox
 * without History, or a rate-limited push must never break navigation.
 *
 * Returns whether an entry was actually added, so the caller only ever unwinds
 * entries it owns.
 */
export function pushSettingsHistoryEntry(): boolean {
	if (typeof window === "undefined") return false;
	try {
		window.history.pushState({ ktabSettings: true }, "");
		return true;
	} catch {
		// Firefox throws when a page has too many pushState calls in a burst.
		// The route still moves; only the browser-Back tie is lost.
		return false;
	}
}

/**
 * Step back one entry, or report that the shell owns none. Reads as a boolean
 * so the caller can fall back to moving the route itself.
 */
export function stepSettingsBrowserHistory(): boolean {
	if (typeof window === "undefined") return false;
	try {
		window.history.back();
		return true;
	} catch {
		return false;
	}
}

/**
 * Give back the entries the shell pushed, so closing Settings leaves the
 * dashboard's history exactly where it was before the sheet opened.
 */
export function unwindSettingsHistory(entries: number): void {
	if (typeof window === "undefined" || entries <= 0) return;
	try {
		window.history.go(-entries);
	} catch {
		// Nothing to unwind (a sandbox without History). The route is gone
		// either way; only the browser's stack keeps the stale entries.
	}
}
