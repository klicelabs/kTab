// bun test runs outside a browser, so this file installs the shims the two
// media first-paint paths need before the dynamic imports below evaluate:
// localStorage (icon mirror), IndexedDB (thumbnail bytes), and Image/canvas
// (the card-scale re-encode).

import { expect, test } from "bun:test";
import { indexedDB as fakeIndexedDB } from "fake-indexeddb";

import type { IconCacheEntry } from "../src/stores/icon-cache-store";

Object.defineProperty(globalThis, "indexedDB", {
	configurable: true,
	value: fakeIndexedDB,
});

const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
	getItem: (k: string) => (mem.has(k) ? (mem.get(k) as string) : null),
	setItem: (k: string, v: string) => void mem.set(k, String(v)),
	removeItem: (k: string) => void mem.delete(k),
	clear: () => mem.clear(),
} as Storage;

/** Natural size the fake decode reports; the tests set it per case. */
let nextSize = { width: 3024, height: 1964 };

class FakeImage {
	naturalWidth = 0;
	naturalHeight = 0;
	src = "";
	async decode() {
		this.naturalWidth = nextSize.width;
		this.naturalHeight = nextSize.height;
	}
}

const COMPACT = `data:image/jpeg;base64,${"C".repeat(4_000)}`;
let drawnCanvas: { width: number; height: number } | null = null;

(globalThis as Record<string, unknown>).Image = FakeImage;
(globalThis as Record<string, unknown>).document = {
	createElement: (tag: string) => {
		if (tag !== "canvas") throw new Error(`unexpected element: ${tag}`);
		const canvas = {
			width: 0,
			height: 0,
			getContext: () => ({ drawImage: () => undefined }),
			toDataURL: () => COMPACT,
		};
		drawnCanvas = canvas;
		return canvas;
	},
};

const {
	useIconCacheStore,
	writeIconCacheSnapshot,
	readIconCacheSnapshot,
	ICON_CACHE_GENERATION,
	ICON_CACHE_SNAPSHOT_KEY,
} = await import("../src/stores/icon-cache-store");
const { isOversizedThumbnail, shrinkThumbnail, THUMBNAIL_MAX_WIDTH } =
	await import("../src/lib/thumbnail-image");
const { idbGet, saveThumbnail, STORE_THUMBS } = await import("../src/lib/idb");
const { useImageStore } = await import("../src/stores/image-store");

const DAY_MS = 24 * 60 * 60 * 1000;

function iconRecord(overrides: Partial<IconCacheEntry> = {}): IconCacheEntry {
	return {
		kind: "image",
		source: "manifest",
		src: "https://example.com/app-icon.png",
		treatment: "full",
		width: 180,
		height: 180,
		fetchedAt: Date.now(),
		v: ICON_CACHE_GENERATION,
		...overrides,
	};
}

/** Poll an async predicate; the compaction runs off the caller's path. */
async function settle(
	predicate: () => Promise<boolean>,
	label: string,
): Promise<void> {
	for (let attempt = 0; attempt < 100; attempt += 1) {
		if (await predicate()) return;
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	throw new Error(`${label} did not settle`);
}

test("icon mirror keeps valid records and drops malformed ones", () => {
	mem.clear();
	mem.set(ICON_CACHE_SNAPSHOT_KEY, "{not json");
	expect(readIconCacheSnapshot()).toEqual({});

	// The writer prunes expired records; the reader drops unknown shapes.
	writeIconCacheSnapshot({
		"example.com": iconRecord(),
		"unknown-kind.example": { kind: "nonsense" } as never,
		"expired.example": iconRecord({ fetchedAt: Date.now() - 30 * DAY_MS }),
	});
	expect(Object.keys(readIconCacheSnapshot())).toEqual(["example.com"]);
	expect(readIconCacheSnapshot()["example.com"]).toMatchObject({
		kind: "image",
		src: "https://example.com/app-icon.png",
	});
});

test("icon mirror round-trips what the store persists", async () => {
	mem.clear();
	useIconCacheStore.getState().model("mirror.example", iconRecord());
	// Same 400ms debounce as the chrome write; the mirror is written there.
	await new Promise((resolve) => setTimeout(resolve, 500));
	expect(readIconCacheSnapshot()["mirror.example"]).toMatchObject({
		kind: "image",
		treatment: "full",
	});
	// A removed domain leaves the mirror too.
	useIconCacheStore.getState().remove("mirror.example");
	await new Promise((resolve) => setTimeout(resolve, 500));
	expect(readIconCacheSnapshot()).toEqual({});
});

test("only full-viewport captures are considered oversized", () => {
	nextSize = { width: 3024, height: 1964 };
	expect(isOversizedThumbnail(null)).toBe(false);
	expect(isOversizedThumbnail("data:image/jpeg;base64,AAAA")).toBe(false);
	expect(isOversizedThumbnail("https://example.com/icon.png")).toBe(false);
	expect(
		isOversizedThumbnail(`data:image/jpeg;base64,${"A".repeat(200_000)}`),
	).toBe(true);
});

test("shrinkThumbnail re-encodes at card scale and keeps the aspect", async () => {
	const full = `data:image/jpeg;base64,${"A".repeat(200_000)}`;
	nextSize = { width: 3024, height: 1964 };
	drawnCanvas = null;
	expect(await shrinkThumbnail(full)).toBe(COMPACT);
	expect(drawnCanvas?.width).toBe(THUMBNAIL_MAX_WIDTH);
	expect(drawnCanvas?.height).toBe(
		Math.round((1964 / 3024) * THUMBNAIL_MAX_WIDTH),
	);

	// Already card-scale: nothing to gain, so the stored bytes stay as they are.
	nextSize = { width: 480, height: 320 };
	expect(await shrinkThumbnail(full)).toBeNull();
});

test("a legacy capture is compacted once under the same thumbId", async () => {
	const full = `data:image/jpeg;base64,${"A".repeat(200_000)}`;
	nextSize = { width: 3024, height: 1964 };
	const id = await saveThumbnail(full);

	// The read that triggers the repair still returns the stored bytes.
	expect(await useImageStore.getState().getThumbnail(id)).toBe(full);
	await settle(
		async () => (await idbGet(STORE_THUMBS, id)) === COMPACT,
		"thumbnail compaction",
	);

	// Later opens decode the compact image, under the SAME key (the card keeps
	// its thumbId, so nothing else in the setup changes).
	expect(await idbGet(STORE_THUMBS, id)).toBe(COMPACT);
	expect(await useImageStore.getState().getThumbnail(id)).toBe(COMPACT);
});

test("a card-scale capture is never rewritten", async () => {
	nextSize = { width: 480, height: 320 };
	const small = `data:image/jpeg;base64,${"B".repeat(150_000)}`;
	const id = await saveThumbnail(small);
	expect(await useImageStore.getState().getThumbnail(id)).toBe(small);
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(await idbGet(STORE_THUMBS, id)).toBe(small);
});

test("a new capture is written at card scale, not at viewport resolution", async () => {
	// The worker path: createImageBitmap + OffscreenCanvas, no DOM required.
	class FakeOffscreenCanvas {
		width: number;
		height: number;
		drawn: { width: number; height: number } | null = null;
		constructor(width: number, height: number) {
			this.width = width;
			this.height = height;
		}
		getContext() {
			return {
				drawImage: (_image: unknown, _x: number, _y: number, w: number, h: number) => {
					this.drawn = { width: w, height: h };
				},
			};
		}
		async convertToBlob() {
			return new Blob([new Uint8Array(4_096)], { type: "image/jpeg" });
		}
	}
	// The worker has no document, so the capture path must not need one.
	const originalDocument = (globalThis as Record<string, unknown>).document;
	(globalThis as Record<string, unknown>).document = undefined;
	let created: FakeOffscreenCanvas | null = null;
	(globalThis as Record<string, unknown>).OffscreenCanvas = class extends (
		FakeOffscreenCanvas
	) {
		constructor(width: number, height: number) {
			super(width, height);
			created = this;
		}
	};
	(globalThis as Record<string, unknown>).createImageBitmap = async () => ({
		width: 3024,
		height: 1964,
		close: () => undefined,
	});
	try {
		const full = `data:image/jpeg;base64,${"A".repeat(200_000)}`;
		const id = await saveThumbnail(full);
		const stored = await idbGet(STORE_THUMBS, id);
		// Persisted compact on the write, so the card's first read already decodes
		// a card-sized image instead of paying the capture's megapixels.
		expect(stored?.startsWith("data:image/jpeg;base64,")).toBe(true);
		expect((stored as string).length).toBeLessThan(full.length);
		expect(created?.width).toBe(THUMBNAIL_MAX_WIDTH);
		expect(created?.drawn).toEqual({
			width: THUMBNAIL_MAX_WIDTH,
			height: Math.round((1964 / 3024) * THUMBNAIL_MAX_WIDTH),
		});
	} finally {
		(globalThis as Record<string, unknown>).document = originalDocument;
		delete (globalThis as Record<string, unknown>).OffscreenCanvas;
		delete (globalThis as Record<string, unknown>).createImageBitmap;
	}
});

test("brand SVG XML is remembered beyond the document that fetched it", async () => {
	const sessionStore = new Map<string, unknown>();
	const scope = globalThis as Record<string, unknown>;
	scope.chrome = {
		storage: {
			session: {
				get: async (key: string) => ({ [key]: sessionStore.get(key) }),
				set: async (items: Record<string, unknown>) => {
					for (const [key, value] of Object.entries(items)) {
						sessionStore.set(key, value);
					}
				},
			},
		},
	};
	const originalFetch = scope.fetch;
	let fetches = 0;
	const route = "https://cdn.example/brand-mark.svg";
	const xml = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
	scope.fetch = async () => {
		fetches += 1;
		return new Response(xml, { status: 200 });
	};
	try {
		const { getSvgXmlByRoute } = await import("../src/services/svgl");
		expect(await getSvgXmlByRoute(route)).toBe(xml);
		expect(fetches).toBe(1);
		// A brand icon must not refetch on every new tab: the XML is persisted
		// for the session, so a later document reads it back instead.
		expect(sessionStore.get(`svgl:xml:${route}`)).toBe(xml);
		expect(await getSvgXmlByRoute(route)).toBe(xml);
		expect(fetches).toBe(1);
	} finally {
		scope.fetch = originalFetch;
		delete scope.chrome;
	}
});
