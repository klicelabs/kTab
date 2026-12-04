import type { Setup } from "../types";

/**
 * Read-fast localStorage mirror of the whole persisted setup.
 *
 * The persisted state is spread across chrome.storage (settings, active
 * folder) and IndexedDB (the bookmark tree). Both resolve asynchronously, so
 * the first render used store defaults: the empty landing for a beat, then
 * the user's cards and folders popped in. The mirror lets boot start from
 * the last persisted state and lets storage win when it resolves.
 *
 * Contract: chrome.storage.local + IndexedDB are the source of truth. The
 * mirror is written by the coalesced persist path (only after real user
 * state changes, never during hydration), read once before the first
 * render, and never merged ahead of storage.
 */
export const SETUP_SNAPSHOT_KEY = "setup-snapshot";

/**
 * Keep the mirror small enough for localStorage. A very large bookmark set
 * gets no mirror (the app still hydrates, just without the fast first
 * paint) instead of risking a quota error on every write.
 */
const MAX_SNAPSHOT_CHARS = 2_000_000;

/** Exactly the persisted slice (matches the store's partialize). */
export type SetupSnapshot = Pick<
	Setup,
	"folders" | "cards" | "activeFolderId" | "settings" | "itemOrder"
>;

export function snapshotFromSetup(state: Setup): SetupSnapshot {
	return {
		folders: state.folders,
		cards: state.cards,
		activeFolderId: state.activeFolderId,
		settings: state.settings,
		itemOrder: state.itemOrder,
	};
}

/** Best-effort write. Never throws — it must not break the real persist write. */
export function writeSetupSnapshot(state: Setup): void {
	try {
		if (typeof localStorage === "undefined") return;
		const json = JSON.stringify(snapshotFromSetup(state));
		if (json.length > MAX_SNAPSHOT_CHARS) {
			localStorage.removeItem(SETUP_SNAPSHOT_KEY);
			return;
		}
		localStorage.setItem(SETUP_SNAPSHOT_KEY, json);
	} catch {
		// Quota or private-mode failure: drop the mirror, keep persisting.
		try {
			localStorage.removeItem(SETUP_SNAPSHOT_KEY);
		} catch {
			// Mirror is best-effort only.
		}
	}
}

/** Loose read: normalizeState validates the payload exactly like storage. */
export function readSetupSnapshot(): Partial<Setup> | null {
	try {
		if (typeof localStorage === "undefined") return null;
		const raw = localStorage.getItem(SETUP_SNAPSHOT_KEY);
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
			return null;
		return parsed as Partial<Setup>;
	} catch {
		return null;
	}
}
