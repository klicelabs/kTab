import { create } from "zustand";

interface FolderExpandState {
	/** Folder presented in the expanded panel. Null when closed. */
	folderId: string | null;
	/** Present `id` expanded; opening another folder replaces the panel. */
	open: (id: string) => void;
	close: () => void;
}

/**
 * The one expanded-folder session. Ephemeral by design (never persisted)
 * like selection and rename state: the panel lives outside the grid and
 * pager trees so a swipe commit or grid remount never duplicates or
 * strands it. Rendered once in App.
 */
export const useFolderExpandStore = create<FolderExpandState>()((set) => ({
	folderId: null,

	open: (id) => set({ folderId: id }),

	close: () => set({ folderId: null }),
}));
