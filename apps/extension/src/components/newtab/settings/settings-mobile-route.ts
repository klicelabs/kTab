import { useEffect } from "react";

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
 */
export function pushSettingsHistoryEntry(): void {
	if (typeof window === "undefined") return;
	try {
		window.history.pushState({ ktabSettings: true }, "");
	} catch {
		// Firefox throws when a page has too many pushState calls in a burst.
		// The route still moves; only the browser-Back tie is lost.
	}
}

/**
 * Bind the browser/OS Back gesture to the shell while it is on screen. The
 * popstate itself is consumed here — the shell moves one level, nothing else
 * pushes a second copy of the route.
 */
export function useSettingsBackGesture(open: boolean, onBack: () => void) {
	useEffect(() => {
		if (!open || typeof window === "undefined") return;
		const handler = () => onBack();
		window.addEventListener("popstate", handler);
		return () => window.removeEventListener("popstate", handler);
	}, [open, onBack]);
}
