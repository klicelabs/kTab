import { useSyncExternalStore } from "react";
import { TWO_SECTION_COMPACT_MAX_WIDTH_PX } from "../lib/two-section";

/**
 * Two-section compact presentation (phone + tablet up to the 1024 desktop
 * step). Anchored on the two-section mode, never on the global compact
 * tier: classic layout and desktop two-section keep their own behavior.
 * Shared by the newtab App (mode derivation, flight paths) and the
 * settings pane (the mode selector does not render at these widths).
 */
function subscribeTwoSectionCompactViewport(onChange: () => void): () => void {
	const query = window.matchMedia(
		`(max-width: ${TWO_SECTION_COMPACT_MAX_WIDTH_PX}px)`,
	);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

function twoSectionCompactViewportSnapshot(): boolean {
	return window.matchMedia(
		`(max-width: ${TWO_SECTION_COMPACT_MAX_WIDTH_PX}px)`,
	).matches;
}

export function useTwoSectionCompactViewport(): boolean {
	return useSyncExternalStore(
		subscribeTwoSectionCompactViewport,
		twoSectionCompactViewportSnapshot,
		() => false,
	);
}
