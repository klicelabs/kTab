import { isHistoryEditableTarget } from "../../../lib/history";
import type { SearchSettings } from "../../../types";

/**
 * Mobile stuck-search lock point: the main bar becomes the fixed top bar
 * (above the folder chips, Google-Maps style) once its in-flow slot's top
 * reaches this many px from the frame top. Engaging exactly there makes the
 * handoff seamless — the bar's natural position and its fixed position
 * coincide — so there is no pop in either direction.
 */
export const MOBILE_SEARCH_STUCK_TOP_PX = 8;

/**
 * Whether the main search bar has scrolled to its mobile stuck position.
 * A disabled/hidden bar (no laid-out anchor) never sticks.
 */
export function isMobileSearchStuck(input: {
	enabled: boolean;
	anchorTop: number;
	anchorHeight: number;
}): boolean {
	return (
		input.enabled &&
		input.anchorHeight > 0 &&
		input.anchorTop <= MOBILE_SEARCH_STUCK_TOP_PX
	);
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
) {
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
