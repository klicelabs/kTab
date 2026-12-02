import { expect, test } from "bun:test";

const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
	getItem: (k: string) => (mem.has(k) ? (mem.get(k) as string) : null),
	setItem: (k: string, v: string) => void mem.set(k, String(v)),
	removeItem: (k: string) => void mem.delete(k),
	clear: () => mem.clear(),
};

const { SETUP_SNAPSHOT_KEY, writeSetupSnapshot, readSetupSnapshot } =
	await import("../src/lib/setup-snapshot");
const { normalizeState } = await import("../src/lib/storage");

function setup(overrides: Record<string, unknown> = {}) {
	return {
		folders: [{ id: "f1", name: "Home", order: 0, parentId: null }],
		cards: [
			{
				id: "c1",
				folderId: "f1",
				title: "Example",
				url: "https://example.com",
				favicon: null,
				thumbId: null,
				order: 0,
			},
		],
		activeFolderId: "f1",
		itemOrder: { f1: ["card:c1"] },
		settings: { tileSize: "large" },
		...overrides,
	} as never;
}

test("round-trips the persisted tree and normalizes back to it", () => {
	mem.clear();
	writeSetupSnapshot(setup());
	const snap = readSetupSnapshot();
	expect(snap).not.toBeNull();
	const normalized = normalizeState(snap);
	expect(normalized.activeFolderId).toBe("f1");
	expect(normalized.folders.map((f) => f.id)).toEqual(["f1"]);
	expect(normalized.cards.map((c) => c.id)).toEqual(["c1"]);
	expect(normalized.settings.tileSize).toBe("large");
});

test("oversized state keeps no mirror instead of risking quota errors", () => {
	mem.clear();
	writeSetupSnapshot(
		setup({
			cards: [
				{
					id: "c1",
					folderId: "f1",
					title: "x".repeat(2_100_000),
					url: "https://example.com",
					order: 0,
				},
			],
		}),
	);
	expect(mem.has(SETUP_SNAPSHOT_KEY)).toBe(false);
	expect(readSetupSnapshot()).toBeNull();
});

test("malformed mirror reads null", () => {
	mem.clear();
	expect(readSetupSnapshot()).toBeNull();
	mem.set(SETUP_SNAPSHOT_KEY, "{not json");
	expect(readSetupSnapshot()).toBeNull();
	mem.set(SETUP_SNAPSHOT_KEY, JSON.stringify([1, 2, 3]));
	expect(readSetupSnapshot()).toBeNull();
});

test("the store seeds its first render from the mirror", async () => {
	mem.clear();
	writeSetupSnapshot(setup());
	const { useSetupStore } = await import("../src/stores/setup-store");
	const state = useSetupStore.getState();
	expect(state.cards.map((c) => c.id)).toEqual(["c1"]);
	expect(state.folders.map((f) => f.id)).toEqual(["f1"]);
	expect(state.activeFolderId).toBe("f1");
});
