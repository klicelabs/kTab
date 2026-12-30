import { create } from "zustand";

type PagerDisplayState = {
	/** Incoming folder shown by the pill lane mid-drag; null outside a drag. */
	displayRootId: string | null;
	setDisplayRootId: (folderId: string | null) => void;
};

/**
 * The continuous pager's mid-drag pill override lives outside App (same
 * pattern as settings-motion-store): crossing the snap threshold during a
 * drag must re-render only the pill lane, never the whole newtab tree —
 * an App-level state update there cost a >100ms task at 4x CPU on the
 * very frame the finger crosses the threshold. The pager hook writes via
 * `setPagerDisplayRootId`; NavigationToolbar subscribes and falls back to
 * the store's active root whenever the override is null.
 */
export const usePagerDisplayStore = create<PagerDisplayState>((set) => ({
	displayRootId: null,
	setDisplayRootId: (folderId) =>
		set((state) =>
			state.displayRootId === folderId
				? state
				: { displayRootId: folderId },
		),
}));

/** Stable writer for the pager hook's onDisplayChange binding. */
export function setPagerDisplayRootId(folderId: string | null): void {
	usePagerDisplayStore.getState().setDisplayRootId(folderId);
}
