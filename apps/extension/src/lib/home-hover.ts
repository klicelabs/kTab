/** Selector for the visual target a Home hover frame wraps. */
export type HomeHoverTargetKind = "card" | "pane" | "icon";

export interface HomeHoverTarget {
	element: Element;
	kind: HomeHoverTargetKind;
	/** How far the frame sits outside `element`, in px. */
	outset: number;
}

export interface HomeHoverBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Frame outset around the target, matching the switcher's frame padding. */
export const HOME_HOVER_OUTSET = 8;
/**
 * The Quick Links rail draws 48px tiles where the grid draws 76px ones. The
 * same 8px frame around a smaller tile reads as a padded box instead of a
 * highlight around the icon, so the rail keeps a tighter one.
 */
export const QUICK_LINK_HOVER_OUTSET = 4;

const TILE_SELECTOR = ".icon-app-tile, .icon-folder-tile";

/**
 * Which box the shared Home hover frame should wrap.
 *
 *   card  bookmark/folder card in Card layout — the cell is the card.
 *   pane  Icon layout with Icon surfaces — the whole glass pane, label
 *         included, so the frame wraps the item as one object.
 *   icon  Icon layout without the pane — the bare tile square; the label
 *         stays outside the glass, like the switcher caption.
 *
 * Quick Links is a second icon row: it is a launch rail of icons, never a
 * card, so it resolves exactly like the flat icon layout even though it
 * lives outside the bookmark grid.
 */
export function resolveHomeHoverTarget(cell: Element): HomeHoverTarget | null {
	const onRail = cell.closest("[data-quick-links]") !== null;
	const iconLayout =
		onRail || cell.closest(".dial-grid")?.getAttribute("data-layout") === "icon";
	if (!iconLayout)
		return { element: cell, kind: "card", outset: HOME_HOVER_OUTSET };
	const pane = cell.querySelector(".icon-glass-tile");
	if (pane) return { element: pane, kind: "pane", outset: 0 };
	const tile = cell.querySelector(TILE_SELECTOR);
	if (!tile) return null;
	return {
		element: tile,
		kind: "icon",
		outset: onRail ? QUICK_LINK_HOVER_OUTSET : HOME_HOVER_OUTSET,
	};
}

/** Stage-relative box for a measured target, expanded by the frame outset. */
export function homeHoverBox(
	target: DOMRect,
	stage: DOMRect,
	outset = HOME_HOVER_OUTSET,
): HomeHoverBox {
	return {
		x: target.left - stage.left - outset,
		y: target.top - stage.top - outset,
		width: target.width + outset * 2,
		height: target.height + outset * 2,
	};
}
