/**
 * Folder Ungroup: the folder dissolves into its parent grid in one atomic
 * store write — cards and subfolders keep their relative order at the
 * folder's own slot, the folder disappears, active view repairs, and one
 * history entry undoes/redoes the whole dissolve. Root folders refuse
 * (no parent grid exists for their cards). Run:
 * cd apps/extension && bun test --isolate scripts/
 */
// ---- Minimal browser shims (storage.ts guards chrome; idb stays lazy). ----
const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
	getItem: (k: string) => (mem.has(k) ? (mem.get(k) as string) : null),
	setItem: (k: string, v: string) => void mem.set(k, String(v)),
	removeItem: (k: string) => void mem.delete(k),
	clear: () => mem.clear(),
} as Storage;
(globalThis as Record<string, unknown>).window = {
	addEventListener: () => undefined,
	removeEventListener: () => undefined,
};
(globalThis as Record<string, unknown>).document = {
	addEventListener: () => undefined,
	removeEventListener: () => undefined,
	visibilityState: "visible",
	documentElement: { scrollLeft: 0, scrollTop: 0 },
};

import { expect, test } from "bun:test";
import { getOrderedRefs } from "../src/lib/item-order";
import { useHistoryStore } from "../src/stores/history-store";
import { useSetupStore } from "../src/stores/setup-store";

const S = () => useSetupStore.getState();
const H = () => useHistoryStore.getState();

function card(id: string, folderId: string, order: number) {
	return {
		id,
		folderId,
		title: id,
		url: `https://example.com/${id}`,
		favicon: null,
		thumbId: null,
		order,
	};
}

function seed(activeFolderId = "home") {
	useHistoryStore.getState().clearHistory();
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		folders: [
			{ id: "home", name: "Home", order: 0, parentId: null },
			{ id: "parent", name: "Parent", order: 0, parentId: "home" },
			{ id: "fold", name: "Fold", order: 0, parentId: "parent" },
			{ id: "sub", name: "Sub", order: 1, parentId: "fold" },
			{ id: "empty", name: "Empty", order: 1, parentId: "home" },
		],
		cards: [
			card("p-before", "parent", 0),
			card("p-after", "parent", 1),
			card("c1", "fold", 0),
			card("c2", "fold", 2),
			card("sc1", "sub", 0),
			card("hc", "home", 0),
		],
		activeFolderId,
		itemOrder: {
			__root__: ["folder:home"],
			home: ["folder:parent", "folder:empty", "card:hc"],
			parent: ["card:p-before", "folder:fold", "card:p-after"],
			fold: ["card:c1", "folder:sub", "card:c2"],
			sub: ["card:sc1"],
			empty: [],
		},
	});
}

const keysOf = (container: string) =>
	getOrderedRefs(container, S().folders, S().cards, S().itemOrder ?? {}).map(
		(ref) => `${ref.kind}:${ref.id}`,
	);

test("ungroup moves children into the parent at the folder's slot, order preserved", () => {
	seed();
	S().ungroupFolder("fold");
	expect(S().folders.some((folder) => folder.id === "fold")).toBe(false);
	expect(S().cards.find((entry) => entry.id === "c1")?.folderId).toBe("parent");
	expect(S().cards.find((entry) => entry.id === "c2")?.folderId).toBe("parent");
	expect(S().folders.find((folder) => folder.id === "sub")?.parentId).toBe(
		"parent",
	);
	expect(keysOf("parent")).toEqual([
		"card:p-before",
		"card:c1",
		"folder:sub",
		"card:c2",
		"card:p-after",
	]);
	expect(S().itemOrder?.fold).toBeUndefined();
	expect(keysOf("sub")).toEqual(["card:sc1"]);
	// Untouched containers stay put.
	expect(keysOf("home")).toEqual([
		"folder:parent",
		"folder:empty",
		"card:hc",
	]);
});

test("ungroup is one history entry: undo restores, redo re-dissolves", () => {
	seed();
	S().ungroupFolder("fold");
	expect(H().past).toHaveLength(1);
	const entry = H().past[0];
	if (!entry) throw new Error("expected one history entry");
	expect(entry.summary.kind).toBe("move");
	expect(entry.summary.cardCount).toBe(2);
	expect(entry.summary.folderCount).toBe(1);

	S().applyHistorySnapshot(entry.undo);
	expect(S().folders.some((folder) => folder.id === "fold")).toBe(true);
	expect(S().cards.find((entryCard) => entryCard.id === "c1")?.folderId).toBe(
		"fold",
	);
	expect(S().folders.find((folder) => folder.id === "sub")?.parentId).toBe(
		"fold",
	);
	expect(keysOf("parent")).toEqual([
		"card:p-before",
		"folder:fold",
		"card:p-after",
	]);
	expect(keysOf("fold")).toEqual(["card:c1", "folder:sub", "card:c2"]);

	S().applyHistorySnapshot(entry.redo);
	expect(S().folders.some((folder) => folder.id === "fold")).toBe(false);
	expect(keysOf("parent")).toEqual([
		"card:p-before",
		"card:c1",
		"folder:sub",
		"card:c2",
		"card:p-after",
	]);
});

test("ungrouping the active folder lands the view on its parent (and undo returns)", () => {
	seed("fold");
	S().ungroupFolder("fold");
	expect(S().activeFolderId).toBe("parent");
	const entry = H().past[0];
	if (!entry) throw new Error("expected one history entry");
	S().applyHistorySnapshot(entry.undo);
	expect(S().activeFolderId).toBe("fold");
	S().applyHistorySnapshot(entry.redo);
	expect(S().activeFolderId).toBe("parent");
});

test("root folders and unknown ids refuse without touching state or history", () => {
	seed();
	S().ungroupFolder("home");
	S().ungroupFolder("missing");
	expect(S().folders.some((folder) => folder.id === "home")).toBe(true);
	expect(keysOf("fold")).toEqual(["card:c1", "folder:sub", "card:c2"]);
	expect(H().past).toHaveLength(0);
});

test("empty nested folder ungroups as a plain removal", () => {
	seed();
	S().ungroupFolder("empty");
	expect(S().folders.some((folder) => folder.id === "empty")).toBe(false);
	expect(keysOf("home")).toEqual(["folder:parent", "card:hc"]);
	expect(S().itemOrder?.empty).toBeUndefined();
	const entry = H().past[0];
	if (!entry) throw new Error("expected one history entry");
	expect(entry.summary.kind).toBe("delete");
	S().applyHistorySnapshot(entry.undo);
	expect(S().folders.some((folder) => folder.id === "empty")).toBe(true);
});
