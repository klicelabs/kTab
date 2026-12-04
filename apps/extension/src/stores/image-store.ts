import { create } from "zustand";
import {
	idbClearStores,
	idbDelete,
	idbGet,
	idbGetAllKeys,
	idbPut,
	STORE_BG,
	STORE_THUMBS,
	saveBackground,
	saveThumbnail,
} from "../lib/idb";
import {
	isOversizedThumbnail,
	shrinkThumbnail,
} from "../lib/thumbnail-image";

interface ImageStoreState {
	/** Temporary, non-persisted wallpaper preview used before upload confirmation. */
	previewBackgroundImage: string | null;
	/** Non-persisted solid color while a picker interaction is in progress. */
	previewBackgroundColor: string | null;
	setBackgroundColorPreview: (color: string) => void;
	clearBackgroundColorPreview: () => void;
	setBackgroundPreview: (dataUrl: string) => void;
	clearBackgroundPreview: () => void;
	getThumbnail: (id: string) => Promise<string | null>;
	saveThumbnail: (dataUrl: string) => Promise<string>;
	deleteThumbnail: (id: string) => Promise<void>;
	deleteThumbnails: (ids: readonly string[]) => Promise<void>;
	getBackgroundImage: (id: string) => Promise<string | null>;
	saveBackgroundImage: (dataUrl: string) => Promise<string>;
	deleteBackgroundImage: (id: string) => Promise<void>;
	clearAll: () => Promise<void>;
	/**
	 * P3 hygiene: delete thumbnail bytes whose ids no live card references
	 * and that are not staged on any history entry. Runs once per session,
	 * right after hydration, so bytes orphaned by resets/import/crashes do
	 * not accumulate forever.
	 */
	sweepOrphanThumbnails: (
		referencedIds: readonly (string | null | undefined)[],
		stagedIds: readonly (string | null | undefined)[],
	) => Promise<void>;
}

/**
 * One-time repair of a legacy full-viewport thumbnail (see
 * lib/thumbnail-image.ts): re-encode it at card scale under the SAME key, so
 * the card keeps its thumbId and later new tabs decode a small image instead
 * of repeating the capture's megapixels on every open. Best-effort: a failed
 * repair leaves the stored bytes readable, and the compare-and-set re-read
 * keeps a concurrent replace (refresh, delete, reset) from being overwritten.
 */
async function compactStoredThumbnail(
	id: string,
	stored: string,
): Promise<void> {
	if (!isOversizedThumbnail(stored)) return;
	try {
		const compact = await shrinkThumbnail(stored);
		if (!compact) return;
		if ((await idbGet(STORE_THUMBS, id)) !== stored) return;
		await idbPut(STORE_THUMBS, id, compact);
	} catch {
		// Best-effort: the stored thumbnail stays readable either way.
	}
}

export const useImageStore = create<ImageStoreState>()((set) => ({
	previewBackgroundImage: null,
	previewBackgroundColor: null,
	setBackgroundColorPreview: (color) => set({ previewBackgroundColor: color }),
	clearBackgroundColorPreview: () => set({ previewBackgroundColor: null }),
	setBackgroundPreview: (dataUrl) => set({ previewBackgroundImage: dataUrl }),
	clearBackgroundPreview: () => set({ previewBackgroundImage: null }),
	getThumbnail: async (id: string) => {
		const stored = await idbGet(STORE_THUMBS, id);
		// polish/newtab-entry: a capture saved before the card-scale repair
		// decoded at full viewport size in every new tab; compact it once, off
		// the caller's path, while this read still returns the same bytes.
		if (stored) void compactStoredThumbnail(id, stored);
		return stored;
	},
	saveThumbnail: async (dataUrl: string) => saveThumbnail(dataUrl),
	deleteThumbnail: async (id: string) => {
		if (!id) return;
		await idbDelete(STORE_THUMBS, id);
	},
	// Why best-effort per id: eviction cleanup must never throw or abort
	// the remaining deletes when one IndexedDB write fails.
	deleteThumbnails: async (ids: readonly string[]) => {
		for (const id of ids) {
			if (!id) continue;
			try {
				await idbDelete(STORE_THUMBS, id);
			} catch {
				// Best-effort: ignore one failure, keep deleting the rest.
			}
		}
	},
	getBackgroundImage: async (id: string) => idbGet(STORE_BG, id),
	saveBackgroundImage: async (dataUrl: string) => saveBackground(dataUrl),
	deleteBackgroundImage: async (id: string) => {
		if (!id) return;
		await idbDelete(STORE_BG, id);
	},
	clearAll: async () => {
		await idbClearStores([STORE_THUMBS, STORE_BG]);
		set({ previewBackgroundImage: null, previewBackgroundColor: null });
	},
	sweepOrphanThumbnails: async (referencedIds, stagedIds) => {
		// Why defensive filters: id guards against empty-string deletes.
		const live = new Set(
			referencedIds.filter((id): id is string => Boolean(id)),
		);
		for (const id of stagedIds) {
			if (typeof id === "string" && id) live.add(id);
		}
		let keys: IDBValidKey[] = [];
		try {
			keys = await idbGetAllKeys(STORE_THUMBS);
		} catch {
			// Best-effort hygiene: a failed sweep must never block startup.
			return;
		}
		const orphans = keys.map(String).filter((key) => !live.has(key));
		if (orphans.length === 0) return;
		await useImageStore.getState().deleteThumbnails(orphans);
	},
}));
