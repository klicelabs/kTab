import type {
	LauncherMode,
	LaunchpadBrowsingStyle,
	LaunchpadIconGrid,
	LaunchpadPresentation,
	LaunchpadSort,
} from "../types";
import type { ItemRef } from "./item-order";

/**
 * Launchpad contract: settings normalization, paging and the sort
 * projection, resolved in one place. The Launchpad is a presentation of
 * the setup, never a second copy of it (see GLOSSARY "Launchpad"), so
 * everything here is a pure function over the stored order — no derived
 * state is kept anywhere.
 */

export const LAUNCHPAD_ICON_GRID_BOUNDS = {
	rows: { min: 1, max: 10 },
	cols: { min: 1, max: 12 },
} as const;

/** Coerce a stored value to a valid launcher mode, falling back when unknown. */
export function normalizeLauncherMode(
	value: unknown,
	fallback: LauncherMode,
): LauncherMode {
	if (value === "dashboard" || value === "launchpad") return value;
	return fallback;
}

/** Coerce a stored value to a valid presentation, falling back when unknown. */
export function normalizeLaunchpadPresentation(
	value: unknown,
	fallback: LaunchpadPresentation,
): LaunchpadPresentation {
	if (value === "fullscreen" || value === "window") return value;
	return fallback;
}

/** Coerce a stored value to a valid browsing style, falling back when unknown. */
export function normalizeLaunchpadBrowsingStyle(
	value: unknown,
	fallback: LaunchpadBrowsingStyle,
): LaunchpadBrowsingStyle {
	if (value === "paged" || value === "scroll") return value;
	return fallback;
}

/** Coerce a stored value to a valid sort, falling back when unknown. */
export function normalizeLaunchpadSort(
	value: unknown,
	fallback: LaunchpadSort,
): LaunchpadSort {
	if (value === "manual" || value === "name" || value === "folders") {
		return value;
	}
	return fallback;
}

function normalizeGridDimension(
	value: unknown,
	fallback: number,
	bounds: { min: number; max: number },
): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
	return Math.min(bounds.max, Math.max(bounds.min, Math.floor(value)));
}

/**
 * Coerce a stored icon grid to bounded dimensions. A malformed grid falls
 * back per dimension, so one bad value never discards the other axis.
 */
export function normalizeLaunchpadIconGrid(
	value: unknown,
	fallback: LaunchpadIconGrid,
): LaunchpadIconGrid {
	const raw =
		typeof value === "object" && value !== null
			? (value as { rows?: unknown; cols?: unknown })
			: {};
	return {
		rows: normalizeGridDimension(
			raw.rows,
			fallback.rows,
			LAUNCHPAD_ICON_GRID_BOUNDS.rows,
		),
		cols: normalizeGridDimension(
			raw.cols,
			fallback.cols,
			LAUNCHPAD_ICON_GRID_BOUNDS.cols,
		),
	};
}

/** Items on one paged page (rows × cols, always at least 1). */
export function launchpadPageSize(grid: LaunchpadIconGrid): number {
	const rows = Math.max(1, Math.floor(grid.rows) || 1);
	const cols = Math.max(1, Math.floor(grid.cols) || 1);
	return rows * cols;
}

/**
 * Split items into paged pages of `rows × cols`. An empty list yields no
 * pages; the last page may be short (pages never pad with placeholders).
 */
export function paginateLaunchpadItems<T>(
	items: readonly T[],
	grid: LaunchpadIconGrid,
): T[][] {
	const pageSize = launchpadPageSize(grid);
	const pages: T[][] = [];
	for (let start = 0; start < items.length; start += pageSize) {
		pages.push(items.slice(start, start + pageSize));
	}
	return pages;
}

/**
 * The Launchpad sort projection over the manual (stored) order:
 * - `manual` keeps the order as stored;
 * - `name` interleaves folders and cards A–Z by display name (ties keep
 *   the manual order);
 * - `folders` puts folders first, then cards, each kind keeping its
 *   manual hierarchy order — the "by folder" grouping from the card.
 * `nameOf` supplies the display name; relevance-ranked search results
 * never pass through here (search order wins while filtering).
 */
export function sortLaunchpadRefs(
	refs: readonly ItemRef[],
	sort: LaunchpadSort,
	nameOf: (ref: ItemRef) => string,
): ItemRef[] {
	if (sort === "manual") return [...refs];
	if (sort === "folders") {
		return [
			...refs.filter((ref) => ref.kind === "folder"),
			...refs.filter((ref) => ref.kind === "card"),
		];
	}
	return refs
		.map((ref, index) => ({ ref, index, name: nameOf(ref) }))
		.sort((a, b) => {
			const byName = a.name.localeCompare(b.name, undefined, {
				sensitivity: "base",
			});
			return byName !== 0 ? byName : a.index - b.index;
		})
		.map((entry) => entry.ref);
}
