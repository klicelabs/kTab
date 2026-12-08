import { ext } from "./extension-api";
import { deriveIconLabel } from "./url";

/**
 * Tab switcher user preferences that live under their own local storage keys,
 * independent of the setup envelope — the same contract as the hotkey. Each
 * choice is injected into the payload by the client so the overlay can honor
 * it at render time, and picked up live through storage.onChanged.
 */

/**
 * The one storage route for every switcher choice: read through a normalizer
 * with a fallback (a failed read or an empty key is never an error), and write
 * through the same normalizer so a stale value can never be persisted.
 */
async function readSwitcherChoice<T>(
	key: string,
	normalize: (value: unknown) => T,
	fallback: T,
): Promise<T> {
	try {
		const data = await ext.storage.local.get(key);
		return normalize(data[key]);
	} catch {
		return fallback;
	}
}

async function writeSwitcherChoice<T>(
	key: string,
	value: T,
	normalize: (value: unknown) => T,
): Promise<void> {
	await ext.storage.local.set({ [key]: normalize(value) });
}

/** What the switcher captions show — mirrors the bookmark cards' setting. */
export type SwitcherTitleSource = "title" | "site";

export const TAB_SWITCHER_TITLE_SOURCE_KEY = "ktab-tab-switcher-title-source";
export const DEFAULT_TAB_SWITCHER_TITLE_SOURCE: SwitcherTitleSource = "title";

export function normalizeTabSwitcherTitleSource(
	value: unknown,
): SwitcherTitleSource {
	return value === "site" ? "site" : DEFAULT_TAB_SWITCHER_TITLE_SOURCE;
}

export function readTabSwitcherTitleSource(): Promise<SwitcherTitleSource> {
	return readSwitcherChoice(
		TAB_SWITCHER_TITLE_SOURCE_KEY,
		normalizeTabSwitcherTitleSource,
		DEFAULT_TAB_SWITCHER_TITLE_SOURCE,
	);
}

export function writeTabSwitcherTitleSource(
	value: SwitcherTitleSource,
): Promise<void> {
	return writeSwitcherChoice(
		TAB_SWITCHER_TITLE_SOURCE_KEY,
		value,
		normalizeTabSwitcherTitleSource,
	);
}

/**
 * What the FIRST shortcut press does, Alt+Tab style:
 *   • "stay" (default) — opens the overlay on the CURRENT tab; only further
 *     combo presses cycle, and releasing right away is a no-op stay;
 *   • "next" — the opening press already jumps to the next most recent tab;
 *     a quick tap therefore switches right away.
 */
export type SwitcherFirstPress = "stay" | "next";

export const TAB_SWITCHER_FIRST_PRESS_KEY = "ktab-tab-switcher-first-press";
export const DEFAULT_TAB_SWITCHER_FIRST_PRESS: SwitcherFirstPress = "stay";

export function normalizeTabSwitcherFirstPress(
	value: unknown,
): SwitcherFirstPress {
	return value === "next" ? "next" : DEFAULT_TAB_SWITCHER_FIRST_PRESS;
}

export function readTabSwitcherFirstPress(): Promise<SwitcherFirstPress> {
	return readSwitcherChoice(
		TAB_SWITCHER_FIRST_PRESS_KEY,
		normalizeTabSwitcherFirstPress,
		DEFAULT_TAB_SWITCHER_FIRST_PRESS,
	);
}

export function writeTabSwitcherFirstPress(
	value: SwitcherFirstPress,
): Promise<void> {
	return writeSwitcherChoice(
		TAB_SWITCHER_FIRST_PRESS_KEY,
		value,
		normalizeTabSwitcherFirstPress,
	);
}

/**
 * What committing a card does to the overlay:
 *   • "shortcut" (default) — the overlay is modal; picking a card (or letting
 *     go of the combo modifier) ends it, exactly as before the option existed;
 *   • "sticky" — choosing a card leaves the overlay open, so several tabs can
 *     be opened in a row; only Esc, the scrim, a window blur or activating a
 *     different tab (which hides this one) closes it.
 */
export type SwitcherStayOpen = "shortcut" | "sticky";

export const TAB_SWITCHER_STAY_OPEN_KEY = "ktab-tab-switcher-stay-open";
export const DEFAULT_TAB_SWITCHER_STAY_OPEN: SwitcherStayOpen = "shortcut";

export function normalizeTabSwitcherStayOpen(
	value: unknown,
): SwitcherStayOpen {
	return value === "sticky" ? "sticky" : DEFAULT_TAB_SWITCHER_STAY_OPEN;
}

export function readTabSwitcherStayOpen(): Promise<SwitcherStayOpen> {
	return readSwitcherChoice(
		TAB_SWITCHER_STAY_OPEN_KEY,
		normalizeTabSwitcherStayOpen,
		DEFAULT_TAB_SWITCHER_STAY_OPEN,
	);
}

export function writeTabSwitcherStayOpen(
	value: SwitcherStayOpen,
): Promise<void> {
	return writeSwitcherChoice(
		TAB_SWITCHER_STAY_OPEN_KEY,
		value,
		normalizeTabSwitcherStayOpen,
	);
}

/**
 * Where a chosen card lands: the tab it represents ("current", the default —
 * the overlay switches to that tab) or a freshly created background tab
 * ("new"), which keeps the page you are on in place. The ⌘/Ctrl+Enter and the
 * card's own action always open a new tab regardless of this preference.
 */
export type SwitcherOpenTarget = "current" | "new";

export const TAB_SWITCHER_OPEN_TARGET_KEY = "ktab-tab-switcher-open-target";
export const DEFAULT_TAB_SWITCHER_OPEN_TARGET: SwitcherOpenTarget = "current";

export function normalizeTabSwitcherOpenTarget(
	value: unknown,
): SwitcherOpenTarget {
	return value === "new" ? "new" : DEFAULT_TAB_SWITCHER_OPEN_TARGET;
}

export function readTabSwitcherOpenTarget(): Promise<SwitcherOpenTarget> {
	return readSwitcherChoice(
		TAB_SWITCHER_OPEN_TARGET_KEY,
		normalizeTabSwitcherOpenTarget,
		DEFAULT_TAB_SWITCHER_OPEN_TARGET,
	);
}

export function writeTabSwitcherOpenTarget(
	value: SwitcherOpenTarget,
): Promise<void> {
	return writeSwitcherChoice(
		TAB_SWITCHER_OPEN_TARGET_KEY,
		value,
		normalizeTabSwitcherOpenTarget,
	);
}

/** Caption text for a switcher card, honoring the configured title source. */
export function resolveSwitcherTitle(
	tab: { title: string; url: string },
	source: SwitcherTitleSource,
): string {
	const page = tab.title || tab.url || "Untitled tab";
	return source === "site" ? deriveIconLabel(tab.url) || page : page;
}
