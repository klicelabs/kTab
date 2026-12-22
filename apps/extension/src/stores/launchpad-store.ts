import { create } from "zustand";

interface LaunchpadState {
	/** Whether the Launchpad surface is presented over the dashboard. */
	open: boolean;
	/**
	 * Folder whose contents the Launchpad grid presents. Null until first
	 * open; the opener passes the dashboard's active folder, and the
	 * window mode's category tabs switch it between root folders.
	 */
	contextFolderId: string | null;
	/** Present the Launchpad over `folderId`'s contents. */
	openLaunchpad: (folderId: string) => void;
	/** Dismiss to the dashboard (Esc / backdrop). Session-only. */
	close: () => void;
	/** Switch the presented folder without closing (category tabs). */
	setContextFolderId: (folderId: string) => void;
}

/**
 * The one Launchpad session. Ephemeral by design (never persisted) like
 * the expanded-folder session: the surface lives outside the grid and
 * pager trees so a swipe commit or grid remount never duplicates or
 * strands it. Rendered once in App, before the expanded-folder overlay
 * (same z layer, later sibling wins when a folder expands over it).
 */
export const useLaunchpadStore = create<LaunchpadState>()((set) => ({
	open: false,
	contextFolderId: null,

	openLaunchpad: (folderId) => set({ open: true, contextFolderId: folderId }),

	close: () => set({ open: false }),

	setContextFolderId: (folderId) => set({ contextFolderId: folderId }),
}));
