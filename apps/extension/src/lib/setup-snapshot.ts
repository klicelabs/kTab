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
 * Keep the mirror small enough for localStorage (10MB origin quota on
 * Chrome; this is the only large key). A very large bookmark set gets a
 * light mirror (see writeSetupSnapshot) or none at all (the app still
 * hydrates, just without the fast first paint) instead of risking a quota
 * error on every write.
 */
const MAX_SNAPSHOT_CHARS = 4_000_000;

/** Exactly the persisted slice (matches the store's partialize). */
export type SetupSnapshot = Pick<
	Setup,
	"folders" | "cards" | "activeFolderId" | "settings" | "itemOrder"
>;

/**
 * Whether the mirror no longer describes `state`. The mirror used to be
 * written only when absent, so an install whose storage moved on (import,
 * cross-tab sync, folder deletion elsewhere) kept booting from the stale
 * mirror — the visible first paint could be the wrong (even empty) folder
 * until hydration landed, and on a slow phone that read as "bookmarks
 * missing on first load". Lengths + active folder catch every structural
 * divergence cheaply; a same-shape rename still repaints from storage
 * within a frame, which is the pre-existing contract.
 */
export function isSetupSnapshotStale(
	snap: Partial<Setup> | null,
	state: SetupSnapshot,
): boolean {
	if (!snap) return true;
	if (snap.activeFolderId !== state.activeFolderId) return true;
	if (snap.cards?.length !== state.cards.length) return true;
	if (snap.folders?.length !== state.folders.length) return true;
	return false;
}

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
		const snapshot = snapshotFromSetup(state);
		let json = JSON.stringify(snapshot);
		if (json.length > MAX_SNAPSHOT_CHARS) {
			// Light retry: browser-captured data: favicons are re-resolvable
			// after hydration, so a mirror without them still paints the
			// right folders/cards on first load instead of no mirror at all
			// (which made every boot start from empty defaults).
			const light = {
				...snapshot,
				cards: snapshot.cards.map((card) =>
					card.favicon?.startsWith("data:") && card.favicon.length > 2048
						? { ...card, favicon: null }
						: card,
				),
			};
			json = JSON.stringify(light);
		}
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
