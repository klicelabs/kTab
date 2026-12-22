import { useSyncExternalStore } from "react";

/**
 * Section boundary state for the two-section home, synced AFTER the visual
 * flight lands. The flight itself updates refs + frame data-* attributes
 * directly on the DOM; this store is the small logical surface React
 * components subscribe to (Search morph access, toolbar inert guard) so the
 * post-landing sync never re-renders the App tree.
 */
export interface SectionBoundaryState {
	/** Mobile search anchor has scrolled past the toolbar (Search morph). */
	compactSearch: boolean;
	/** Main search bar has reached its sticky lock point. */
	searchStuck: boolean;
	/** Grid section reached its resting line below the toolbar. */
	gridSectionActive: boolean;
}

const initialState: SectionBoundaryState = {
	compactSearch: false,
	searchStuck: false,
	gridSectionActive: false,
};

let state: SectionBoundaryState = initialState;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function getSectionBoundaryState(): SectionBoundaryState {
	return state;
}

export function setSectionBoundaryState(
	patch: Partial<SectionBoundaryState>,
): void {
	let changed = false;
	const next = { ...state };
	for (const key of Object.keys(patch) as Array<keyof SectionBoundaryState>) {
		const value = patch[key];
		if (value !== undefined && next[key] !== value) {
			next[key] = value;
			changed = true;
		}
	}
	if (!changed) return;
	state = next;
	for (const listener of listeners) listener();
}

export function useSectionBoundary<K extends keyof SectionBoundaryState>(
	key: K,
): SectionBoundaryState[K] {
	return useSyncExternalStore(
		subscribe,
		() => state[key],
		() => initialState[key],
	);
}
