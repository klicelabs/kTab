/**
 * Cold-start active-folder regression (device-verified 2026-12-11).
 *
 * Persisted envelopes are COMPACTED: folders/cards/itemOrder live in
 * IndexedDB and the chrome.storage envelope keeps only settings +
 * activeFolderId. getItem normalized that envelope BEFORE merging the IDB
 * tree, and normalizeState re-targeted activeFolderId to a default folder
 * because the compacted folder list is empty. When the library contains a
 * real folder with id "default" (an empty "Home"), the second normalize
 * kept the clobbered value: every cold start landed on the empty folder
 * ("Add a link" only) until a folder switch remounted the grid. The merge
 * must restore the persisted selection and validate it against the tree.
 * Behavioral evidence: scripts/bench-coldstart.mjs scenario
 * s5-compacted-envelope-default-folder (fails before, passes after).
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { indexedDB as fakeIndexedDB } from "fake-indexeddb";
import { DEFAULT_SETUP } from "../src/lib/constants";

Object.defineProperty(globalThis, "indexedDB", {
	configurable: true,
	value: fakeIndexedDB,
});

const values = new Map<string, unknown>();
const local = {
	async get(keys: string | string[] | Record<string, unknown>) {
		const requested = Array.isArray(keys)
			? keys
			: typeof keys === "string"
				? [keys]
				: Object.keys(keys);
		return Object.fromEntries(
			requested.flatMap((key) =>
				values.has(key) ? [[key, values.get(key)]] : [],
			),
		);
	},
	async set(items: Record<string, unknown>) {
		for (const [key, value] of Object.entries(items)) values.set(key, value);
	},
	async remove(keys: string | string[]) {
		for (const key of Array.isArray(keys) ? keys : [keys]) values.delete(key);
	},
	async getBytesInUse(keys: string | string[] | null) {
		const selected =
			keys === null ? [...values.keys()] : Array.isArray(keys) ? keys : [keys];
		return selected.reduce(
			(total, key) =>
				total +
				(values.has(key)
					? new TextEncoder().encode(String(values.get(key))).byteLength
					: 0),
			0,
		);
	},
};

(globalThis as Record<string, unknown>).chrome = {
	storage: {
		local,
		onChanged: {
			addListener: () => undefined,
			removeListener: () => undefined,
		},
	},
};
(globalThis as Record<string, unknown>).localStorage = {
	getItem: (key: string) => (values.get(key) as string | undefined) ?? null,
	setItem: (key: string, value: string) => void values.set(key, value),
	removeItem: (key: string) => void values.delete(key),
} as Storage;

const { chromeStorageAdapter, flushPersist } = await import(
	"../src/lib/storage"
);

test("compacted envelope + IDB tree hydrates onto the persisted active folder, not the empty default folder", async () => {
	const state = structuredClone(DEFAULT_SETUP);
	state.folders = [
		{ id: "speed", name: "Speed Dial", order: 0, parentId: null },
		{ id: "default", name: "Home", order: 0, parentId: "speed" },
	];
	state.activeFolderId = "speed";
	state.cards = [
		{
			id: "card-a",
			folderId: "speed",
			title: "A",
			url: "https://example.com/a",
			favicon: null,
			thumbId: null,
			order: 0,
		},
		{
			id: "card-b",
			folderId: "speed",
			title: "B",
			url: "https://example.com/b",
			favicon: null,
			thumbId: null,
			order: 1,
		},
	];
	state.itemOrder = {
		__root__: ["folder:speed"],
		speed: ["card:card-a", "card:card-b", "folder:default"],
		default: [],
	};

	// Persist through the real path: IDB tree + compacted envelope.
	await chromeStorageAdapter.setItem("perch-setup", { state, version: 0 });
	await flushPersist();
	const envelope = JSON.parse(values.get("perch-setup") as string) as {
		state: { folders: unknown[]; cards: unknown[]; activeFolderId: string };
	};
	expect(envelope.state.folders).toEqual([]);
	expect(envelope.state.activeFolderId).toBe("speed");

	const hydrated = await chromeStorageAdapter.getItem("perch-setup");
	expect(hydrated?.state.activeFolderId).toBe("speed");
	expect(hydrated?.state.cards.map((card) => card.id)).toEqual([
		"card-a",
		"card-b",
	]);
	expect(hydrated?.state.folders.find((f) => f.id === "default")?.name).toBe(
		"Home",
	);
});

test("a persisted active folder that no longer exists still falls back inside the tree", async () => {
	const state = structuredClone(DEFAULT_SETUP);
	state.folders = [
		{ id: "speed", name: "Speed Dial", order: 0, parentId: null },
		{ id: "default", name: "Home", order: 0, parentId: "speed" },
	];
	state.activeFolderId = "speed";
	state.cards = [];
	state.itemOrder = { __root__: ["folder:speed"], speed: [], default: [] };
	await chromeStorageAdapter.setItem("perch-setup", { state, version: 0 });
	await flushPersist();

	// The envelope now points at a deleted folder; hydration must pick a
	// real folder from the tree rather than keeping the dangling id.
	const raw = JSON.parse(values.get("perch-setup") as string) as {
		state: { activeFolderId: string };
	};
	raw.state.activeFolderId = "deleted-folder";
	values.set("perch-setup", JSON.stringify(raw));

	const hydrated = await chromeStorageAdapter.getItem("perch-setup");
	expect(hydrated?.state.activeFolderId).not.toBe("deleted-folder");
	expect(
		hydrated?.state.folders.some(
			(f) => f.id === hydrated?.state.activeFolderId,
		),
	).toBe(true);
});
