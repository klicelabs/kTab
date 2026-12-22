import type { FolderOpenBehavior } from "../types";

/**
 * Folder activation contract: one preference, resolved in one place.
 *
 * `navigate` is the shipped behavior — the folder becomes the active page.
 * `expand` keeps the current page mounted and presents the folder in a
 * floating panel over it (the macOS Launchpad presentation). Every
 * tile-level entry point (click, keyboard, context-menu Open, the selection
 * chevron) calls `onOpen` on the preview card, and the grid dispatches that
 * single call through `folderOpenActionFor`, so all of them obey the same
 * choice. Toolbar tabs, search navigation and drag spring-loading are
 * navigation surfaces, not tile activations, and never consult this.
 */

export type FolderOpenAction = FolderOpenBehavior;

/** Coerce a stored value to a valid behavior, falling back when unknown. */
export function normalizeFolderOpenBehavior(
	value: unknown,
	fallback: FolderOpenBehavior,
): FolderOpenBehavior {
	if (value === "navigate" || value === "expand") return value;
	return fallback;
}

/** The action a folder-tile activation resolves to under `behavior`. */
export function folderOpenActionFor(
	behavior: FolderOpenBehavior,
): FolderOpenAction {
	return behavior === "expand" ? "expand" : "navigate";
}

/**
 * Rows the expanded panel needs for `itemCount` items at `columns` per row.
 * The panel height derives from this count (capped by the viewport, with
 * the overflow scrolling inside the panel) instead of a fixed height.
 */
export function expandRowCount(itemCount: number, columns: number): number {
	if (itemCount <= 0) return 0;
	const safeColumns = Math.max(1, Math.floor(columns) || 1);
	return Math.ceil(itemCount / safeColumns);
}
