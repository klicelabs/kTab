import {
	belowBreakpointQuery,
	gridGapOverride,
	isBelowBreakpoint,
} from "@ktab/ui/lib/breakpoints";
import { REORDER_TWEEN } from "@ktab/ui/lib/ease";
import {
	defaultRangeExtractor,
	type Virtualizer,
	useVirtualizer,
} from "@tanstack/react-virtual";
import { useDraggable, useDroppable } from "@dnd-kit/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
	type CSSProperties,
	memo,
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import { useGridDnd } from "../../hooks/use-grid-dnd";
import { useMarqueeSelection } from "../../hooks/use-marquee-selection";
import { useMeasuredWidth } from "../../hooks/use-measured-width";
import { useTouchItemDrag } from "../../hooks/use-touch-item-drag";
import {
	CARD_ASPECT_RATIO,
	CARD_WIDTH_FACTOR,
	COMPACT_CARD_TILE_WIDTH_CAP,
	GRID_GAP_PX,
	TILE_SIZE_DIMENSIONS,
} from "../../lib/constants";
import { folderOpenActionFor } from "../../lib/folder-expand";
import {
	planGroupFolderDrop,
	resolveDragGroup,
	resolveFrozenDragGroup,
	splitGroupKinds,
} from "../../lib/drag-group";
import {
	fitColumnCount,
	fitExpandedColumnGap,
	fitRowLeftOffset,
	fitStretchedCellWidth,
	gridCellLayout,
} from "../../lib/grid-fit";
import type { HistorySummary } from "../../lib/history";
import {
	beginGestureCapture,
	buildHistoryEntry,
	clearFrozenDragGroup,
	clearGestureCapture,
	freezeDragGroup,
	takeGestureCapture,
} from "../../lib/history-capture";
import { hoverEffectParts } from "../../lib/hover-effect";
import { computeIconGridMaxWidth, iconGridConfig } from "../../lib/icon-layout";
import {
	getOrderedRefs,
	type ItemOrder,
	type ItemRef,
} from "../../lib/item-order";
import type { NavigationState } from "../../lib/navigation";
import { PAGE_VARIANTS, type PageMotionContext } from "../../lib/page-motion";
import { selectedAncestorOf } from "../../lib/selection-model";
import { cn } from "../../lib/utils";
import { useFolderExpandStore } from "../../stores/folder-expand-store";
import { useHistoryStore } from "../../stores/history-store";
import { useRenameStore } from "../../stores/rename-store";
import { useSelectionStore } from "../../stores/selection-store";
import { computeGridMaxWidth, useSetupStore } from "../../stores/setup-store";
import type { Card, Folder } from "../../types";
import { DialCard } from "./dial-card";
import { DialHoverVeil } from "./dial-hover-veil";
import {
	FolderPreviewCard,
	type FolderPreviewItem,
} from "./folders/folder-preview-card";

const REDUCED_GRID_TRANSITION = { duration: 0.08 } as const;
// Ordinary large folders (up to a few hundred cards) render in full: the
// browser owns their scroll, so no card can be left outside the virtual
// window after a scroll, a reload, or a folder navigation.
const VIRTUALIZE_AFTER = 250;
const VIRTUAL_OVERSCAN_ROWS = 3;

/**
 * Rework 13: during a deep-born touch return on compact two-section the
 * scroller runs inside the return-clamp window (hero layout box shifted up
 * by the grid rest, raw offset reduced by the same amount; the
 * data-return-clamp-offset attribute carries that amount). The physical
 * minimum then IS the grid rest, so the compositor can never paint past it.
 * The virtualizer must keep reading logical coordinates so the same rows
 * stay rendered across the window's enter/exit: offset = raw + clamp.
 */
const observeReturnClampOffset = (
	instance: Virtualizer<HTMLElement, Element>,
	cb: (offset: number, isScrolling: boolean) => void,
): (() => void) | undefined => {
	const element = instance.scrollElement;
	if (!element) return;
	const readOffset = () => {
		if (instance.options.horizontal) return element.scrollLeft;
		const clamp = Number(element.dataset.returnClampOffset || 0);
		return element.scrollTop + (Number.isFinite(clamp) ? clamp : 0);
	};
	let fallback: ReturnType<typeof setTimeout> | null = null;
	const clearFallback = () => {
		if (fallback !== null) {
			clearTimeout(fallback);
			fallback = null;
		}
	};
	const createHandler = (isScrolling: boolean) => () => {
		cb(readOffset(), isScrolling);
		clearFallback();
		if (isScrolling) {
			fallback = setTimeout(() => {
				fallback = null;
				cb(readOffset(), false);
			}, instance.options.isScrollingResetDelay);
		}
	};
	const handler = createHandler(true);
	const endHandler = createHandler(false);
	element.addEventListener("scroll", handler, { passive: true });
	element.addEventListener("scrollend", endHandler, { passive: true });
	return () => {
		element.removeEventListener("scroll", handler);
		element.removeEventListener("scrollend", endHandler);
		clearFallback();
	};
};

interface CardGridMetrics {
	width: number;
	tileWidth: number;
	columnGap: number;
	rowGap: number;
	columns: number;
	scrollMargin: number;
	/** Visible icon tile width (glass pane or flat square) — narrower than
	 * the cell by launcher design; fit-mode edges hug this, not the cell. */
	iconTileWidth: number;
}

/**
 * Pre-measurement metrics for the grid's first commit.
 *
 * The width comes from the grid's OWN box, never from `window.innerWidth`: a
 * narrow window with a wide stage and a wide window with a squeezed stage have
 * to resolve different column counts, and a gutter guessed from the window is
 * already baked into the measured width. `null` (the very first commit, before
 * the layout effect has run) falls back to the capped stage width, which the
 * measurement corrects before the browser paints.
 */
function initialGridMetrics(
	containerWidth: number | null,
	gridMaxWidth: number,
	cellWidth: number,
	columnGap: number,
	rowGap: number,
	maxColumns: number,
	safePadding: number,
	forcedColumns?: number,
): CardGridMetrics {
	// Fit mode has no finite cap and no measured box on the very first
	// commit: the width would be Infinity and every cell would land
	// off-stage. One cell wide is the honest pre-measurement answer; the
	// layout effect re-measures before paint settles.
	const rawWidth =
		Math.min(gridMaxWidth, containerWidth ?? gridMaxWidth) - safePadding * 2;
	const width = Math.max(
		cellWidth,
		Number.isFinite(rawWidth) ? rawWidth : cellWidth,
	);
	const columns =
		forcedColumns ?? fitColumnCount(width, cellWidth, columnGap, maxColumns);
	return {
		width,
		tileWidth: cellWidth,
		columnGap,
		rowGap,
		columns,
		scrollMargin: 0,
		iconTileWidth: cellWidth,
	};
}

interface DialGridProps {
	/** Item-order container being rendered (the active folder id). */
	folderId: string;
	cards: Card[];
	subfolders: Folder[];
	allCards: Card[];
	allFolders: Folder[];
	itemOrder: ItemOrder;
	cardCounts: Record<string, number>;
	previewCards: Record<string, FolderPreviewItem[]>;
	onDelete: (id: string) => void;
	onDeleteFolder: (id: string) => void;
	onOpenFolder: (id: string) => void;
	onNewSubfolder: (parentId: string) => void;
	/** Single-set mixed move (one coalesced write, no half-moved window). */
	onMoveItems: (
		cardIds: string[],
		folderIds: string[],
		targetFolderId: string,
	) => void;
	onLiveReorder: (
		container: string,
		dragged: ItemRef,
		target: ItemRef,
		position: "before" | "after",
	) => void;
	/** Contiguous group reorder: one block move, one store write. */
	onReorderGroup: (
		container: string,
		groupIds: string[],
		target: ItemRef,
		position: "before" | "after",
	) => void;
	/** Block card insert for folder-preview drops (reparents as needed). */
	onInsertCardsAt: (
		targetFolderId: string,
		cardIds: string[],
		targetCardId: string,
		position: "before" | "after",
	) => void;
	onPreviewDrop: (
		targetFolderId: string,
		draggedCardId: string,
		targetCardId: string,
		position: "before" | "after",
	) => void;
	onCombineCards: (draggedCardId: string, targetCardId: string) => void;
	canNestFolder: (folderId: string, targetFolderId: string) => boolean;
	navigation: NavigationState;
	emptyState?: ReactNode;
	/**
	 * Offscreen pager neighbour: skip thumbnail IDB reads/decodes until the
	 * slide is dragged in. Icon verdicts stay (idle-scheduled + cached);
	 * the expensive per-card work is image decode, multiplied ×3 grids.
	 */
	mediaDeferred?: boolean;
}

function DialGridImpl({
	folderId,
	cards,
	subfolders,
	allCards,
	allFolders,
	itemOrder,
	cardCounts,
	previewCards,
	onDelete,
	onDeleteFolder,
	onOpenFolder,
	onNewSubfolder,
	onMoveItems,
	onLiveReorder,
	onReorderGroup,
	onInsertCardsAt,
	onPreviewDrop,
	onCombineCards,
	canNestFolder,
	navigation,
	emptyState,
	mediaDeferred = false,
}: DialGridProps) {
	const tileSize = useSetupStore((s) => s.settings.tileSize);
	// Folder-tile activation preference: enter the folder page or expand it
	// in place. Read here so the memo comparator (props-only) still sees
	// behavior changes through the store subscription.
	const folderOpenBehavior = useSetupStore(
		(s) => s.settings.folderOpenBehavior,
	);
	const maxColumns = useSetupStore((s) => s.settings.maxColumns);
	const settingsGridFit = useSetupStore((s) => s.settings.gridFit);
	const dialLayout = useSetupStore((s) => s.settings.dialLayout);
	const cardAspect = useSetupStore((s) => s.settings.cardAspect);
	// The lane's width is the only width that decides the grid's columns: a
	// phone window with a wide stage and a desktop window with a squeezed
	// stage must resolve different counts, and the CSS gutter is already baked
	// into the measured content box. Measured first so every derivation below
	// (compact tier, effective fit, icon geometry) reads the same width.
	//
	// Measure the wrap's CONTENT width, never the grid's own rendered width.
	// The grid's width depends on `gridFit`: non-fit applies `margin-inline:
	// auto` on the stage (cancelling the safe-padding negative margin → 24px
	// narrower), fit does not. Measuring the grid fed that difference back
	// into `compactStage`: around 820px viewport the 756px non-fit grid fell
	// under the 760 compact breakpoint, flipped to fit (780px), flipped back,
	// and re-rendered three grids forever. The wrap's content box is the
	// available lane and does not depend on the decision it feeds.
	const [wrapRef, containerWidth] = useMeasuredWidth<HTMLElement>({
		contentBox: true,
	});
	const gridRef = useRef<HTMLDivElement>(null);
	// Unmeasured first frame: guess the tier synchronously so the initial
	// metrics already use compact geometry (a desktop guess on a phone
	// painted wrong columns/height first, then jumped — or stayed broken).
	const compactStage =
		containerWidth !== null
			? isBelowBreakpoint("compact", containerWidth)
			: typeof window !== "undefined" &&
				typeof window.matchMedia === "function" &&
				window.matchMedia(belowBreakpointQuery("compact")).matches;
	// Prescribed mobile column map (product spec): card large fills the
	// width in ONE column, medium is 2, small is 3 with spacing; icon
	// mode is always 4. Cell widths derive from the measured stage via
	// fit-stretch, never from a fixed tile width.
	const compactPresetColumns =
		dialLayout === "icon"
			? 4
			: tileSize === "small"
				? 3
				: tileSize === "large"
					? 1
					: 2;
	// Compact stages always fit-stretch: cards fill the width (no dead
	// lateral space beside a centered capped column) and icon columns come
	// from the compact geometry. Desktop keeps the user's fit preference.
	const gridFit = settingsGridFit || compactStage;
	const iconGrid = iconGridConfig(tileSize, compactStage);
	// Fit mode releases the column cap: the stage spans the full content
	// width (the toolbar's own box) and every column that fits is used.
	const columnCap = gridFit ? Number.POSITIVE_INFINITY : maxColumns;
	// Landscape is the one shape wider than its tile: the cell — and therefore
	// every column count, track and stretch — follows the widened width, while
	// the height ratio still derives from that same number.
	const cardWidthFactor =
		dialLayout === "card" ? (CARD_WIDTH_FACTOR[cardAspect] ?? 1) : 1;
	const gridMaxWidth = gridFit
		? Number.POSITIVE_INFINITY
		: dialLayout === "icon"
			? computeIconGridMaxWidth(tileSize, maxColumns)
			: computeGridMaxWidth(tileSize, maxColumns) * cardWidthFactor;
	const reduceMotion = useReducedMotion() ?? false;
	const motionContext: PageMotionContext = { ...navigation, reduceMotion };

	// Sibling displacement during live reorder: an interruptible ease-out
	// tween (<300ms). Springs stay reserved for hierarchy travel.
	const reorderTransition = reduceMotion
		? REDUCED_GRID_TRANSITION
		: REORDER_TWEEN;

	const selectedIds = useSelectionStore((s) => s.selectedIds);
	const selectedItems = useSelectionStore((s) => s.items);
	const inheritedFrom = useMemo(() => {
		if (selectedIds.includes(folderId)) return folderId;
		const folder = allFolders.find((candidate) => candidate.id === folderId);
		if (!folder) return null;
		return selectedAncestorOf(
			{ id: folderId, kind: "folder", sourceId: folder.parentId ?? null },
			selectedItems,
			allFolders,
		);
	}, [folderId, allFolders, selectedIds, selectedItems]);
	const toggle = useSelectionStore((s) => s.toggle);
	const selectRange = useSelectionStore((s) => s.selectRange);
	const clearSelection = useSelectionStore((s) => s.clear);

	// Single interleaved order: folders and cards share one sequence, so
	// folders participate in ordering instead of being pinned first.
	const orderedRefs = useMemo(
		() => getOrderedRefs(folderId, subfolders, cards, itemOrder),
		[folderId, subfolders, cards, itemOrder],
	);
	const folderById = useMemo(
		() => new Map(subfolders.map((f) => [f.id, f])),
		[subfolders],
	);
	const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

	// Clear selection on Escape (M16: honors an earlier consumer's claim
	// via defaultPrevented — settings/sidebar, search, history confirmation
	// each own their Esc; a plain Esc here is the only one that clears).
	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			if (e.key === "Escape") {
				if (e.defaultPrevented) return;
				clearSelection();
				e.preventDefault();
			}
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [clearSelection]);

	const cardHeightRatio =
		CARD_ASPECT_RATIO[cardAspect] ?? CARD_ASPECT_RATIO.vertical;
	const initialCellWidth =
		dialLayout === "icon"
			? iconGrid.cellWidth
			: compactStage
				? Math.min(
						(TILE_SIZE_DIMENSIONS[tileSize]?.width ?? 160) * cardWidthFactor,
						COMPACT_CARD_TILE_WIDTH_CAP[tileSize] ?? 168,
					)
				: (TILE_SIZE_DIMENSIONS[tileSize]?.width ?? 160) * cardWidthFactor;
	const initialColumnGap =
		dialLayout === "icon"
			? iconGrid.columnGap
			: (gridGapOverride(containerWidth ?? Number.POSITIVE_INFINITY) ??
				GRID_GAP_PX);
	const initialRowGap =
		dialLayout === "icon" ? iconGrid.rowGap : initialColumnGap;
	const initialSafePadding = dialLayout === "icon" ? iconGrid.safePadding : 12;
	const fallbackMetrics = useMemo(
		() =>
			initialGridMetrics(
				containerWidth,
				gridMaxWidth,
				initialCellWidth,
				initialColumnGap,
				initialRowGap,
				columnCap,
				// Fit mode mirrors the safe padding with a negative stage margin,
				// so the stage's content width never loses the padding.
				gridFit ? 0 : initialSafePadding,
				compactStage ? compactPresetColumns : undefined,
			),
		[
			containerWidth,
			gridFit,
			gridMaxWidth,
			initialCellWidth,
			initialColumnGap,
			initialRowGap,
			initialSafePadding,
			maxColumns,
		],
	);
	const [gridMetrics, setGridMetrics] = useState(fallbackMetrics);
	const cellAspectStyle =
		dialLayout === "card"
			? {
					["--card-height-ratio" as string]: String(cardHeightRatio),
					// A unitless multiplier, not a px width: the stylesheet resolves it
					// against --tile-w, so the cell keeps following the Tile size
					// setting without waiting for a measurement.
					["--card-width-factor" as string]: String(cardWidthFactor),
					// Compact stages use the prescribed column map: the flow-grid
					// path taken during drags must resolve the same tracks as
					// fit-stretch. --tile-w is the BASE width the stylesheet
					// multiplies by --card-width-factor, so divide it back out
					// (setting the capped product here double-applied the
					// factor and overlapped landscape cards).
					...(compactStage
						? {
								["--tile-w" as string]: `${
									containerWidth !== null
										? (containerWidth -
												(compactPresetColumns - 1) * initialColumnGap) /
											compactPresetColumns /
											cardWidthFactor
										: (COMPACT_CARD_TILE_WIDTH_CAP[tileSize] ?? 168) /
											cardWidthFactor
								}px`,
							}
						: {}),
				}
			: {};

	const [focusedRow, setFocusedRow] = useState<number | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: folderId swaps the keyed grid DOM node; remeasure the new node after navigation.
	useEffect(() => {
		const grid = gridRef.current;
		if (!grid) return;

		const measure = () => {
			const rect = grid.getBoundingClientRect();
			if (rect.width <= 0) return;
			const styles = getComputedStyle(grid);
			const naturalTileWidth =
				dialLayout === "icon"
					? iconGrid.cellWidth
					: (Number.parseFloat(styles.getPropertyValue("--tile-w")) ||
							TILE_SIZE_DIMENSIONS[tileSize]?.width ||
							160) * cardWidthFactor;
			// Compact stages column-count from the capped width (see
			// COMPACT_CARD_TILE_WIDTH_CAP); fit-stretch then fills the stage.
			// The compact decision reads the wrap's lane width, the same source
			// as `compactStage`; the grid's own rendered width differs between
			// fit and non-fit and must not re-classify itself.
			const tileWidth =
				dialLayout === "card" && compactStage
					? Math.min(
							naturalTileWidth,
							COMPACT_CARD_TILE_WIDTH_CAP[tileSize] ?? 168,
						)
					: naturalTileWidth;
			const responsiveGap =
				dialLayout === "icon"
					? iconGrid.columnGap
					: Number.parseFloat(styles.getPropertyValue("--grid-gap")) ||
						GRID_GAP_PX;
			const columnGap =
				(dialLayout === "card"
					? Number.parseFloat(styles.columnGap)
					: Number.NaN) || responsiveGap;
			const rowGap =
				(dialLayout === "card"
					? Number.parseFloat(styles.rowGap)
					: Number.NaN) ||
				(dialLayout === "icon" ? iconGrid.rowGap : responsiveGap);
			const columns = compactStage
				? compactPresetColumns
				: fitColumnCount(rect.width, tileWidth, columnGap, columnCap);
			const scrollElement = grid.closest<HTMLElement>(
				"[data-speed-dial-scroll]",
			);
			const clampOffset = scrollElement
				? Number(scrollElement.dataset.returnClampOffset || 0)
				: 0;
			const scrollMargin = scrollElement
				? rect.top -
					scrollElement.getBoundingClientRect().top +
					scrollElement.scrollTop +
					(Number.isFinite(clampOffset) ? clampOffset : 0)
				: rect.top + window.scrollY;
			// Fit mode hugs the VISIBLE icon tile: the cell is wider than the
			// tile by design (launcher breathing room), so the fit edges must
			// follow the tile, not the cell, or the row starts one inset away
			// from the toolbar line. Glass panes and flat icon squares differ,
			// so the rendered tile is measured, not derived.
			const iconTile =
				dialLayout === "icon"
					? (
							grid.querySelector<HTMLElement>(".icon-glass-tile") ??
							grid.querySelector<HTMLElement>(
								'.icon-app-tile:not([data-mini="true"])',
							)
						)?.getBoundingClientRect().width
					: undefined;
			const next: CardGridMetrics = {
				width: rect.width,
				tileWidth,
				columnGap,
				rowGap,
				columns,
				scrollMargin: Math.max(0, scrollMargin),
				iconTileWidth:
					dialLayout === "icon"
						? iconTile && iconTile > 0
							? iconTile
							: iconGrid.cellWidth
						: tileWidth,
			};
			setGridMetrics((current) =>
				current.width === next.width &&
				current.tileWidth === next.tileWidth &&
				current.columnGap === next.columnGap &&
				current.rowGap === next.rowGap &&
				current.columns === next.columns &&
				current.scrollMargin === next.scrollMargin &&
				current.iconTileWidth === next.iconTileWidth
					? current
					: next,
			);
		};

		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(grid);
		window.addEventListener("resize", measure);
		// A display-style or fit toggle re-measures the same element at the same
		// width, so no resize ever fires and the previous layout's numbers stayed
		// cached: cards stacked on top of each other, icon cells still on the old
		// gutter. Re-measure once the new layout has painted, then once more after
		// the first frame settles.
		const frame = requestAnimationFrame(measure);
		const settle = window.setTimeout(measure, 120);
		return () => {
			cancelAnimationFrame(frame);
			window.clearTimeout(settle);
			observer.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, [
		dialLayout,
		folderId,
		iconGrid.cellWidth,
		iconGrid.columnGap,
		iconGrid.rowGap,
		cardWidthFactor,
		columnCap,
		compactPresetColumns,
		compactStage,
		gridFit,
		tileSize,
	]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: Folder changes reset the virtual keyboard focus row.
	useEffect(() => setFocusedRow(null), [folderId]);

	const isInContainer = useCallback(
		(ref: ItemRef) =>
			ref.kind === "card" ? cardById.has(ref.id) : folderById.has(ref.id),
		[cardById, folderById],
	);

	const containerName = useCallback(
		(containerId: string) =>
			allFolders.find((f) => f.id === containerId)?.name ?? "Home",
		[allFolders],
	);

	/** Display label for a single moved item (card title / folder name). */
	const singleItemLabel = useCallback(
		(kind: "card" | "folder", id: string) => {
			if (kind === "card") {
				const title = allCards.find((c) => c.id === id)?.title?.trim();
				return title && title.length > 0 ? title : undefined;
			}
			return allFolders.find((f) => f.id === id)?.name;
		},
		[allCards, allFolders],
	);

	/**
	 * Diff the gesture capture against live state and commit one atomic
	 * history entry (announced by the history manager with Undo). No-op
	 * drops produce no entry and no toast. Returns whether an entry was
	 * committed, so drops settle selection only on real commits.
	 */
	const commitGestureHistory = useCallback(
		(summary: HistorySummary): boolean => {
			const capture = takeGestureCapture();
			if (!capture) return false;
			const state = useSetupStore.getState();
			const entry = buildHistoryEntry(
				capture,
				state.cards,
				state.folders,
				state.itemOrder,
				summary,
			);
			if (!entry) return false;
			useHistoryStore.getState().commit(entry);
			return true;
		},
		[],
	);

	// A committed drop ends the gesture: the moved members land in their
	// normal state and the selection (plus tray) closes. Keeping them
	// selected would reopen the tray over items the user just finished
	// moving. When nothing moved, the previous selection is left untouched.
	const settleMovedSelection = useCallback(
		(cardIds: string[], folderIds: string[]) => {
			if (cardIds.length === 0 && folderIds.length === 0) return;
			useSelectionStore.getState().clear();
		},
		[],
	);

	// Multi-item drop on folder: the whole drag group moves in source order;
	// cards already inside the target stay put, folders nest when valid.
	// One store call — a mixed group can never be half-moved.
	const handleDropOnFolder = useCallback(
		(draggedId: string, targetFolderId: string) => {
			const draggedKind = allCards.some((c) => c.id === draggedId)
				? ("card" as const)
				: ("folder" as const);
			// L8: consume the group frozen at dragstart — a selection cleared
			// mid-drag must not shrink this drop to the first member.
			const group = resolveFrozenDragGroup(
				{ kind: draggedKind, id: draggedId },
				useSelectionStore.getState().items,
				allCards,
				allFolders,
				itemOrder,
			);
			const { movableCards, movableFolders, refusedFolders } =
				planGroupFolderDrop(
					group,
					targetFolderId,
					(id) => allCards.find((c) => c.id === id)?.folderId,
					canNestFolder,
				);
			// H8 (decisão P2-A): a mixed group whose folders cannot nest
			// refuses WHOLE — a cards-only move would strand the folders
			// silently. Feedback beats partial silence.
			if (movableCards.length > 0 && refusedFolders.length > 0) {
				toast.warning("Some folders can't go inside that folder", {
					description:
						"Drop them on the grid background or move them individually.",
				});
				clearFrozenDragGroup();
				return;
			}
			if (movableCards.length > 0 || movableFolders.length > 0) {
				onMoveItems(movableCards, movableFolders, targetFolderId);
				const total = movableCards.length + movableFolders.length;
				const committed = commitGestureHistory({
					kind: "move",
					total,
					cardCount: movableCards.length,
					folderCount: movableFolders.length,
					dest: containerName(targetFolderId),
					label:
						total === 1
							? singleItemLabel(
									movableCards.length === 1 ? "card" : "folder",
									(movableCards[0] ?? movableFolders[0]) as string,
								)
							: undefined,
				});
				if (committed) settleMovedSelection(movableCards, movableFolders);
			}
		},
		[
			allCards,
			allFolders,
			itemOrder,
			onMoveItems,
			canNestFolder,
			settleMovedSelection,
			commitGestureHistory,
			containerName,
			singleItemLabel,
		],
	);

	// Drop on empty grid background. The whole drag group moves in source
	// order, cards and folders in one store call so a spring-loaded container
	// swap cannot split the move or leave half of the selection behind.
	const handleBackgroundDrop = useCallback(
		(dragged: ItemRef) => {
			// L8: frozen group wins over the live selection (mid-drag clears).
			const group = resolveFrozenDragGroup(
				dragged,
				useSelectionStore.getState().items,
				allCards,
				allFolders,
				itemOrder,
			);
			const { cardIds, folderIds } = splitGroupKinds(group);
			const movableCards = cardIds.filter((id) =>
				allCards.some((card) => card.id === id),
			);
			const movableFolders = folderIds.filter((id) =>
				canNestFolder(id, folderId),
			);
			if (movableCards.length > 0 || movableFolders.length > 0) {
				onMoveItems(movableCards, movableFolders, folderId);
				const total = movableCards.length + movableFolders.length;
				const committed = commitGestureHistory({
					kind: "move",
					total,
					cardCount: movableCards.length,
					folderCount: movableFolders.length,
					dest: containerName(folderId),
					label:
						total === 1
							? singleItemLabel(
									movableCards.length === 1 ? "card" : "folder",
									(movableCards[0] ?? movableFolders[0]) as string,
								)
							: undefined,
				});
				if (committed) settleMovedSelection(movableCards, movableFolders);
			}
		},
		[
			allCards,
			allFolders,
			itemOrder,
			folderId,
			onMoveItems,
			canNestFolder,
			settleMovedSelection,
			commitGestureHistory,
			containerName,
			singleItemLabel,
		],
	);

	// Dragstart rule: dragging an unselected item starts a fresh single drag
	// (previous selection clears); dragging a selected item carries the whole
	// set with a premium group overlay instead of N duplicated cards.
	// Either way the live order is frozen for history: hover writes mutate
	// it, and the drop diffs back to this capture for one atomic entry.
	const handleItemDragStart = useCallback(
		(ref: ItemRef) => {
			beginGestureCapture(allCards, allFolders, itemOrder);
			const store = useSelectionStore.getState();
			const sourceId =
				ref.kind === "card"
					? (allCards.find((card) => card.id === ref.id)?.folderId ?? folderId)
					: (allFolders.find((folder) => folder.id === ref.id)?.parentId ??
						null);
			const selectedAncestor = selectedAncestorOf(
				{ ...ref, sourceId },
				store.items,
				allFolders,
			);
			if (selectedAncestor) {
				const parent: ItemRef = { kind: "folder", id: selectedAncestor };
				freezeDragGroup(
					resolveDragGroup(
						parent,
						store.items,
						allCards,
						allFolders,
						itemOrder,
					),
				);
				return parent;
			}
			if (!store.selectedIds.includes(ref.id)) {
				store.clear();
				// L8: freeze the single-item group — drop sites must never
				// fall back to whatever selection existed at dragstart.
				freezeDragGroup([
					{
						kind: ref.kind,
						id: ref.id,
						sourceId:
							ref.kind === "card"
								? (allCards.find((c) => c.id === ref.id)?.folderId ?? folderId)
								: folderId,
					},
				]);
				return;
			}
			// L8: freeze the full source-ordered group for every drop site.
			freezeDragGroup(
				resolveDragGroup(ref, store.items, allCards, allFolders, itemOrder),
			);
		},
		[allCards, allFolders, itemOrder, folderId],
	);

	const dnd = useGridDnd({
		onResolveDragGroup: useCallback(
			(dragged: ItemRef) =>
				resolveDragGroup(
					dragged,
					useSelectionStore.getState().items,
					allCards,
					allFolders,
					itemOrder,
				),
			[allCards, allFolders, itemOrder],
		),
		onLiveReorder: useCallback(
			(dragged: ItemRef, target: ItemRef, position: "before" | "after") => {
				// One drag operation → one group insertion: when the grabbed
				// item belongs to a multi-selection, the whole source-ordered
				// block moves contiguously instead of one member at a time.
				const group = resolveDragGroup(
					dragged,
					useSelectionStore.getState().items,
					allCards,
					allFolders,
					itemOrder,
				);
				const local = group.filter((member) => member.sourceId === folderId);
				if (local.length > 1) {
					onReorderGroup(
						folderId,
						local.map((member) => member.id),
						target,
						position,
					);
					return;
				}
				onLiveReorder(folderId, dragged, target, position);
			},
			[
				onLiveReorder,
				onReorderGroup,
				folderId,
				allCards,
				allFolders,
				itemOrder,
			],
		),
		onCombineCards,
		onDropOnFolder: handleDropOnFolder,
		onBackgroundDrop: handleBackgroundDrop,
		// Raw navigation, NOT handleOpenFolderTile: spring-loading is part
		// of an active drag and must enter the folder page so the drop can
		// land inside it; the expand preference governs tile activation only.
		onOpenFolder,
		// Spring-open arms on every folder center in both layouts. In icon
		// mode the stacked ninth preview slot owns its own spring and stops
		// propagation, so the two never double-fire: slot hover opens via
		// the stack, body hover via the grid — one coherent model.
		allowFolderSpringLoad: true,
		onPreviewLiveReorder: useCallback(
			(
				targetFolderId: string,
				dragged: ItemRef,
				target: ItemRef,
				position: "before" | "after",
			) => {
				if (
					dragged.kind !== "card" ||
					target.kind !== "card" ||
					allCards.find((card) => card.id === dragged.id)?.folderId !==
						targetFolderId
				)
					return;
				onLiveReorder(targetFolderId, dragged, target, position);
			},
			[allCards, onLiveReorder],
		),
		onPreviewDrop: useCallback(
			(
				targetFolderId: string,
				draggedCardId: string,
				targetCardId: string,
				position: "before" | "after",
			) => {
				// Preview drops commit the selected card block once, in source
				// order, instead of once per member. Folders cannot be
				// preview-represented, so a mixed selection moves its cards.
				// L8: the frozen group survives a mid-drag selection clear.
				const group = resolveFrozenDragGroup(
					{ kind: "card", id: draggedCardId },
					useSelectionStore.getState().items,
					allCards,
					allFolders,
					itemOrder,
				);
				const block = group
					.filter((member) => member.kind === "card")
					.map((member) => member.id);
				if (block.length > 1) {
					onInsertCardsAt(targetFolderId, block, targetCardId, position);
					const committed = commitGestureHistory({
						kind: "move",
						total: block.length,
						cardCount: block.length,
						folderCount: 0,
						dest: containerName(targetFolderId),
						label:
							block.length === 1
								? singleItemLabel("card", block[0] as string)
								: undefined,
					});
					if (committed) settleMovedSelection(block, []);
					return;
				}
				onPreviewDrop(targetFolderId, draggedCardId, targetCardId, position);
				// Single preview drops reparent too: diff the gesture so the
				// move stays reversible.
				const committed = commitGestureHistory({
					kind: "move",
					total: 1,
					cardCount: 1,
					folderCount: 0,
					dest: containerName(targetFolderId),
					label: singleItemLabel("card", draggedCardId),
				});
				if (committed) settleMovedSelection([draggedCardId], []);
			},
			[
				onPreviewDrop,
				onInsertCardsAt,
				settleMovedSelection,
				commitGestureHistory,
				containerName,
				singleItemLabel,
				allCards,
				allFolders,
				itemOrder,
			],
		),
		// A foreign item dropped on an item EDGE lands exactly at the previewed
		// position. A foreign folder (e.g. a navbar top-folder dragged onto the
		// grid) nests into the folder being viewed — the same semantics as a
		// background drop, refused for self/descendant targets. A foreign card
		// reparents to the viewed folder at the previewed edge.
		onForeignEdgeDrop: useCallback(
			(dragged: ItemRef, target: ItemRef, position: "before" | "after") => {
				if (dragged.kind === "folder") {
					if (!canNestFolder(dragged.id, folderId)) return;
					onMoveItems([], [dragged.id], folderId);
					return;
				}
				if (target.kind !== "card") return;
				onInsertCardsAt(folderId, [dragged.id], target.id, position);
			},
			[canNestFolder, folderId, onMoveItems, onInsertCardsAt],
		),
		// Edge-reorder settlement: folder/background drops already committed
		// (and consumed the capture) above. Whatever capture remains here is
		// a same-container reorder — or a no-op drop, which diffs to nothing.
		onDropSettled: useCallback(
			(dragged: ItemRef) => {
				// L8: settle against the frozen group, then retire it — the
				// gesture is over and a stale freeze must not leak into the
				// next unrelated drop.
				const group = resolveFrozenDragGroup(
					dragged,
					useSelectionStore.getState().items,
					allCards,
					allFolders,
					itemOrder,
				);
				clearFrozenDragGroup();
				const local = group.filter((member) => member.sourceId === folderId);
				commitGestureHistory({
					kind: "reorder",
					total: local.length > 0 ? local.length : 1,
					cardCount: local.filter((m) => m.kind === "card").length,
					folderCount: local.filter((m) => m.kind === "folder").length,
					container: containerName(folderId),
				});
			},
			[
				allCards,
				allFolders,
				itemOrder,
				folderId,
				commitGestureHistory,
				containerName,
			],
		),
		canNest: canNestFolder,
		isInContainer,
		onItemDragStart: handleItemDragStart,
		onSnapshotOrder: useCallback(() => {
			const base = useSetupStore.getState().itemOrder;
			if (!base) return null;
			const copy: ItemOrder = {};
			for (const [container, keys] of Object.entries(base)) {
				copy[container] = [...keys];
			}
			return copy;
		}, []),
		onRestoreOrder: useCallback((snapshot: ItemOrder) => {
			useSetupStore.getState().restoreItemOrder(snapshot);
		}, []),
	}, folderId);

	// Empty-grid drop surface: dropping on the section appends to this
	// container (the spring-load safety net — the moved item always lands
	// even when navigation swapped the grid mid-drag).
	const { ref: backgroundDropRef } = useDroppable({
		id: `grid-bg:${folderId}`,
		data: { type: "grid-background", containerId: folderId },
	});
	const setSectionRefs = useCallback(
		(el: HTMLElement | null) => {
			wrapRef.current = el;
			backgroundDropRef(el);
		},
		[wrapRef, backgroundDropRef],
	);

	// Touch drag (single item): lift → drag with live reorder (siblings
	// FLIP via the same layout animation as mouse DnD) or long-hold →
	// selection. Touch stays on this bespoke engine; mouse/pen/keyboard
	// run on the dnd-kit coordinator above.
	const touchItemDrag = useTouchItemDrag({
		resolveRef: (id) =>
			cardById.has(id)
				? { kind: "card", id }
				: folderById.has(id)
					? { kind: "folder", id }
					: null,
		isDragExcluded: (id) => selectedIds.length > 1 && selectedIds.includes(id),
		onDragStart: (ref) => {
			const base = useSetupStore.getState().itemOrder;
			const snapshot: ItemOrder | null = base
				? Object.fromEntries(Object.entries(base).map(([k, v]) => [k, [...v]]))
				: null;
			beginGestureCapture(allCards, allFolders, itemOrder);
			const selection = useSelectionStore.getState();
			if (!selection.selectedIds.includes(ref.id)) {
				selection.clear();
				freezeDragGroup([
					{
						...ref,
						sourceId:
							ref.kind === "card"
								? (allCards.find((c) => c.id === ref.id)?.folderId ?? folderId)
								: folderId,
					},
				]);
			} else {
				freezeDragGroup(
					resolveDragGroup(
						ref,
						selection.items,
						allCards,
						allFolders,
						itemOrder,
					),
				);
			}
			return snapshot;
		},
		onRestore: (snapshot) => {
			useSetupStore.getState().restoreItemOrder(snapshot);
		},
		onSettleCancelled: () => {
			clearGestureCapture();
			clearFrozenDragGroup();
		},
		onLiveReorder: (dragged, target, position) => {
			onLiveReorder(folderId, dragged, target, position);
		},
		onSettle: (ref) => {
			const group = resolveFrozenDragGroup(
				ref,
				useSelectionStore.getState().items,
				allCards,
				allFolders,
				itemOrder,
			);
			clearFrozenDragGroup();
			const local = group.filter((member) => member.sourceId === folderId);
			commitGestureHistory({
				kind: "reorder",
				total: local.length > 0 ? local.length : 1,
				cardCount: local.filter((m) => m.kind === "card").length,
				folderCount: local.filter((m) => m.kind === "folder").length,
				container: containerName(folderId),
			});
		},
		onToggleSelect: (ref) => {
			toggle({ id: ref.id, kind: ref.kind, sourceId: folderId });
		},
	});

	// The coordinator outlives container swaps (same hook instance): when the
	// folder changes mid-gesture (spring-load navigation), clear only visuals
	// tied to the previous container. The native payload must remain available
	// to the newly rendered grid until the browser emits drop/dragend/Escape.
	const dndResetVisuals = dnd.resetVisuals;
	useEffect(() => {
		if (folderId) dndResetVisuals();
	}, [folderId, dndResetVisuals]);

	// Ordered view items with explicit source metadata for range select.
	const orderedItems = useMemo(
		() =>
			orderedRefs.map((ref) => ({
				id: ref.id,
				kind: ref.kind,
				sourceId: folderId,
			})),
		[orderedRefs, folderId],
	);

	// Every member of a group drag dims together so the whole payload reads
	// as one lifted unit, not one dimmed card plus silent passengers.
	const dragGroupIds = useMemo(() => {
		if (!dnd.drag) return null;
		if (!selectedIds.includes(dnd.drag.id)) return new Set([dnd.drag.id]);
		return new Set(selectedIds);
	}, [dnd.drag, selectedIds]);

	// Rubber-band selection owns empty-space presses; item presses stay
	// with DnD. Results land in the one selection store, so tray,
	// Select-all and group drag consume them untouched.
	const hoverEffect = useSetupStore((s) => s.settings.hoverEffect);
	const hoverParts = hoverEffectParts(hoverEffect);
	const marquee = useMarqueeSelection({
		folderId,
		items: orderedItems,
	});
	const cellLayout = gridCellLayout(
		orderedRefs.length,
		VIRTUALIZE_AFTER,
		gridFit,
	);
	// Fit mode always uses the absolute cell layout: its alignment math is
	// per-cell, and CSS grid tracks cannot align rows differently. Windowing is
	// a separate decision and stays behind the threshold in every layout, so a
	// fit grid aligns per cell without ever dropping a card out of the DOM.
	const absoluteCells =
		// An empty page keeps the plain flow layout: the absolute cell path pins an
		// explicit height from the row count, so with zero items the stage collapsed
		// to 0 and its empty state (the add-link CTA) was clipped away by the
		// stage's overflow — present in the DOM, invisible on screen.
		orderedRefs.length > 0 &&
		cellLayout.absoluteCells &&
		(dialLayout === "card" || iconGrid.folderSpan === 1) &&
		!dnd.drag &&
		!marquee.marqueeActive;
	const virtualized = cellLayout.windowed && absoluteCells;
	// Fit-mode cell geometry: a grid that fits in one row keeps its natural
	// tile size and centers; the moment a second row exists, every column
	// fills the stage to its right edge and all rows sit flush left, pinned
	// to the toolbar's visual edges. Card tiles stretch to divide the width
	// exactly; icon tiles keep the launcher's "icon never grows" rule and
	// spread the spare width into the column gutters instead.
	const fitSingleRow = orderedRefs.length <= gridMetrics.columns;
	const fitCellWidth =
		gridFit && !fitSingleRow
			? dialLayout === "card"
				? fitStretchedCellWidth(
						gridMetrics.width,
						gridMetrics.columns,
						gridMetrics.columnGap,
					)
				: // Icon hug: the cell narrows to the visible tile so the row's
					// first and last tile edges land on the toolbar line.
					gridMetrics.iconTileWidth
			: gridMetrics.tileWidth;
	const fitColumnGap =
		gridFit && !fitSingleRow && gridMetrics.columns > 1
			? dialLayout === "icon"
				? // The icon never grows, the gutter does: the width the hug freed
					// up spreads into the column gaps.
					fitExpandedColumnGap(
						gridMetrics.width,
						gridMetrics.columns,
						fitCellWidth,
					)
				: gridMetrics.columnGap
			: gridMetrics.columnGap;
	const virtualCellWidth = fitCellWidth;
	// Height always derives from the ACTIVE cell width — natural or stretched —
	// so the three card shapes (landscape 0.82, square 1, portrait 1.12) keep
	// one identical silhouette at every viewport: the card tile fills its cell
	// (h-full w-full) and the media covers it, so the ratio is the whole look.
	const virtualCellHeight =
		dialLayout === "icon"
			? iconGrid.cellHeight
			: fitCellWidth * cardHeightRatio;
	const virtualRowSize = virtualCellHeight + gridMetrics.rowGap;
	const virtualRowCount = Math.ceil(orderedRefs.length / gridMetrics.columns);
	const rangeExtractor = useCallback(
		(range: Parameters<typeof defaultRangeExtractor>[0]) => {
			const indexes = defaultRangeExtractor(range);
			const retainedRows =
				focusedRow === null
					? []
					: [focusedRow, focusedRow + 1].filter(
							(row) => row >= 0 && row < virtualRowCount,
						);
			if (retainedRows.length === 0) return indexes;
			return [...new Set([...indexes, ...retainedRows])].sort((a, b) => a - b);
		},
		[focusedRow, virtualRowCount],
	);
	const virtualizer = useVirtualizer({
		count: virtualRowCount,
		getScrollElement: () =>
			gridRef.current?.closest<HTMLElement>("[data-speed-dial-scroll]") ?? null,
		estimateSize: () => virtualRowSize,
		overscan: VIRTUAL_OVERSCAN_ROWS,
		enabled: virtualized,
		scrollMargin: gridMetrics.scrollMargin,
		initialRect: { width: gridMetrics.width, height: 720 },
		observeElementOffset: observeReturnClampOffset,
		rangeExtractor,
	});
	const virtualRows = virtualized ? virtualizer.getVirtualItems() : [];
	// The virtualizer can legitimately report no rows on its first frames
	// (scroll element not measured yet on a slow first mount). Rendering
	// zero indexes then blanks the grid until something forces a remount —
	// the "bookmarks only appear after changing page" failure. Until the
	// virtualizer produces rows, mount the first windowful directly; the
	// indexes are identical to the virtualizer's first range, so the swap
	// is invisible.
	const fallbackVirtualIndexes =
		virtualized && virtualRows.length === 0 && orderedRefs.length > 0
			? Array.from(
					{
						length: Math.min(
							orderedRefs.length,
							Math.max(1, gridMetrics.columns) * (1 + VIRTUAL_OVERSCAN_ROWS),
						),
					},
					(_, index) => index,
				)
			: null;
	const renderedIndexes = virtualized
		? (fallbackVirtualIndexes ??
			virtualRows.flatMap((row) => {
				const start = row.index * gridMetrics.columns;
				return Array.from(
					{ length: Math.min(gridMetrics.columns, orderedRefs.length - start) },
					(_, offset) => start + offset,
				);
			}))
		: orderedRefs.map((_, index) => index);
	const virtualGridHeight = Math.max(
		0,
		virtualRowCount * virtualRowSize - gridMetrics.rowGap,
	);
	const virtualCellStyle = (index: number): CSSProperties | undefined => {
		if (!absoluteCells) return undefined;
		const trackWidth =
			gridMetrics.columns * virtualCellWidth +
			(gridMetrics.columns - 1) * gridMetrics.columnGap;
		const column = index % gridMetrics.columns;
		const row = Math.floor(index / gridMetrics.columns);
		const rowLeft = gridFit
			? fitRowLeftOffset(
					gridMetrics.width,
					virtualCellWidth,
					gridMetrics.columnGap,
					Math.min(
						gridMetrics.columns,
						orderedRefs.length - row * gridMetrics.columns,
					),
					fitSingleRow,
				)
			: Math.max(0, (gridMetrics.width - trackWidth) / 2);
		return {
			position: "absolute",
			left: rowLeft + column * (virtualCellWidth + fitColumnGap),
			top: row * virtualRowSize,
			width: virtualCellWidth,
			height: virtualCellHeight,
		};
	};
	const handleVirtualFocus = (event: React.FocusEvent<HTMLDivElement>) => {
		if (!virtualized || !(event.target instanceof Element)) return;
		const row =
			event.target.closest<HTMLElement>("[data-virtual-row]")?.dataset
				.virtualRow;
		if (row !== undefined) setFocusedRow(Number(row));
	};

	function handleSelect(e: React.MouseEvent, id: string) {
		if (e.shiftKey) selectRange(id, orderedItems);
		else
			toggle({
				id,
				kind: cardById.has(id) ? "card" : "folder",
				sourceId: folderId,
			});
	}

	function handleCardClick(e: React.MouseEvent, id: string) {
		// Enter is navigation (keyboard click, detail 0), even in selection
		// mode — Space and the checkbox toggle there. A pointer click toggles
		// whenever selection is already active (whole-item target, same rule
		// as folder tiles below; the checkbox stays as the visual indicator),
		// and modifier-click enters selection from normal mode. Otherwise the
		// link navigates normally.
		if (e.detail === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey) return;
		if (
			e.metaKey ||
			e.ctrlKey ||
			e.shiftKey ||
			useSelectionStore.getState().scope !== null
		) {
			e.preventDefault();
			e.stopPropagation();
			handleSelect(e, id);
		}
	}

	/**
	 * The one tile-activation dispatch: click, keyboard and the context-menu
	 * Open all land here through FolderPreviewCard's `onOpen`, so the
	 * enter-vs-expand preference governs every one of them. Drag
	 * spring-loading deliberately bypasses this and always navigates — a
	 * drop gesture must land inside the folder page, panel or not.
	 */
	function handleOpenFolderTile(id: string) {
		if (folderOpenActionFor(folderOpenBehavior) === "expand") {
			useFolderExpandStore.getState().open(id);
		} else {
			onOpenFolder(id);
		}
	}

	function handleFolderClick(
		e: React.MouseEvent,
		id: string,
		onOpen: () => void,
	) {
		if (
			e.metaKey ||
			e.ctrlKey ||
			e.shiftKey ||
			useSelectionStore.getState().scope !== null
		) {
			// Opening in selection mode uses the sibling chevron or context menu.
			e.preventDefault();
			e.stopPropagation();
			handleSelect(e, id);
		} else {
			onOpen();
		}
	}

	return (
		<section
			ref={setSectionRefs}
			className="dial-grid-wrap mx-auto w-full px-[var(--speed-dial-lateral-gutter)]"
			data-layout={dialLayout}
			data-selection-active={selectedIds.length > 0 ? "true" : undefined}
			data-drag-active={dnd.drag ? "true" : undefined}
			data-dnd-target-type="grid-background"
			data-dnd-container={folderId}
			{...marquee.marqueeProps}
			{...touchItemDrag.sectionProps}
		>
			{marquee.marqueeActive && (
				<div
					aria-hidden="true"
					className="marquee-box"
					ref={marquee.overlayRef}
					style={{ display: "none" }}
				/>
			)}
			<div
				// Both layouts clip identically: transitions slide inside the
				// stage, while outlines/shadows/feedback live in the safe
				// padding (12px card, size-specific icon padding) and never touch
				// the edge. The wrap insets by the toolbar gutter, not the
				// content gutter, so the grid's outer column edge lines up with
				// the toolbar controls at every viewport width in both layouts.
				className={
					dialLayout === "icon"
						? "dial-grid-stage dial-grid-stage-icon overflow-hidden"
						: "dial-grid-stage overflow-hidden"
				}
				data-grid-fit={gridFit ? "true" : undefined}
				// Track width and centering live here (not on the wrap) so the
				// full-bleed wrap stays the interaction surface in both
				// layouts while content alignment never moves.
				style={{
					// Fit mode releases the cap: the stage grows to the wrap's full
					// content box — the same lane the toolbar controls span.
					maxWidth: gridFit ? undefined : gridMaxWidth,
					// Centering belongs to the capped stage only. In fit mode the
					// safe-padding mirror from the stylesheet must stay live: an
					// inline `margin-inline: auto` here would override the negative
					// margin and leave the whole grid inset by the safe padding
					// (12px) from the toolbar controls' edges.
					marginInline: gridFit ? undefined : "auto",
					...(dialLayout === "icon"
						? {
								["--icon-safe-padding" as string]: `${iconGrid.safePadding}px`,
							}
						: {}),
				}}
			>
				<AnimatePresence initial={false} mode="sync" custom={motionContext}>
					<motion.div
						key={folderId}
						initial="initial"
						animate="animate"
						exit="exit"
						variants={PAGE_VARIANTS}
						custom={motionContext}
						className="dial-grid"
						ref={gridRef}
						onFocusCapture={handleVirtualFocus}
						data-tile={tileSize}
						data-layout={dialLayout}
						data-virtualized={virtualized ? "true" : undefined}
						data-nav-direction={navigation.direction}
						data-nav-kind={navigation.kind}
						style={{
							display:
								orderedRefs.length === 0
									? undefined
									: absoluteCells
										? "block"
										: "grid",
							position: absoluteCells ? "relative" : undefined,
							height: absoluteCells ? virtualGridHeight : undefined,
							gridTemplateColumns:
								orderedRefs.length === 0 || absoluteCells
									? undefined
									: dialLayout === "icon"
										? "repeat(auto-fill, var(--icon-cell-w, 104px))"
										: "repeat(auto-fill, calc(var(--tile-w, 148px) * var(--card-width-factor, 1)))",
							gap:
								orderedRefs.length === 0 || absoluteCells
									? undefined
									: dialLayout === "icon"
										? "var(--icon-row-gap) var(--icon-column-gap)"
										: "var(--grid-gap, 22px)",
							justifyContent: orderedRefs.length === 0 ? undefined : "center",
							gridArea: "1 / 1",
							...(dialLayout === "icon"
								? {
										// Fit multi-row hugs the visible tile and spreads the spare
										// width into the gutters. The stage must hug too: the cell's
										// CSS width AND min-width live on this var, so leaving it at
										// the natural cell pushed every icon right of its slot until
										// the row ran past the stage's right edge — icons flush right,
										// a sliver of space on the left.
										["--icon-cell-w" as string]: `${
											gridFit && !fitSingleRow
												? fitCellWidth
												: iconGrid.cellWidth
										}px`,
										["--icon-cell-h" as string]: `${iconGrid.cellHeight}px`,
										["--icon-size" as string]: `${iconGrid.iconSize}px`,
										["--icon-favicon-size" as string]: `${iconGrid.faviconSize}px`,
										["--icon-column-gap" as string]: `${
											gridFit && !fitSingleRow
												? fitColumnGap
												: iconGrid.columnGap
										}px`,
										["--icon-row-gap" as string]: `${iconGrid.rowGap}px`,
										["--icon-label-gap" as string]: `${iconGrid.labelGap}px`,
										["--icon-folder-span" as string]: iconGrid.folderSpan,
									}
								: {}),
							...cellAspectStyle,
						}}
					>
						{/* One shared hover frame behind the items: it springs
						    between them with the switcher motion instead of fading
						    per cell. First child of the grid so the grid-owned icon
						    vars resolve for its radii and cells paint above it. */}
						{hoverParts.selection ? (
							<DialHoverVeil resetKey={folderId} />
						) : null}
						{virtualized ? (
							<div
								aria-hidden="true"
								data-go-to-top-sentinel
								style={{
									position: "absolute",
									top: 2 * virtualCellHeight + gridMetrics.rowGap,
									left: 0,
									width: 1,
									height: 1,
									pointerEvents: "none",
								}}
							/>
						) : null}
						{orderedRefs.length === 0
							? emptyState
							: renderedIndexes.map((index) => {
									const ref = orderedRefs[index];
									if (!ref) return null;
									if (ref.kind === "folder") {
										const folder = folderById.get(ref.id);
										if (!folder) return null;
										const isSelected =
											Boolean(inheritedFrom) || selectedIds.includes(folder.id);
										return (
											// The wrapper is the grid item: in icon mode it
											// must also carry the 2×2 folder span, or the
											// folder content overflows a 1×1 cell and stacks
											// over its neighbours. State attributes ride
											// along so the icon feedback selectors
											// (class + attribute on one element) keep
											// matching.
											<GridCell
												key={folder.id}
												itemRef={{ kind: "folder", id: folder.id }}
												containerId={folderId}
												layout={Boolean(dnd.drag) || touchItemDrag.dragging}
												transition={reorderTransition}
												selected={isSelected}
												dragging={dragGroupIds?.has(folder.id) ?? false}
												virtualRow={
													virtualized
														? Math.floor(index / gridMetrics.columns)
														: undefined
												}
												style={virtualCellStyle(index)}
												className={cn(
													"dial-cell",
													dialLayout === "icon" && "dial-icon-folder-cell",
												)}
											>
												<FolderPreviewCard
													mediaDeferred={mediaDeferred}
													id={folder.id}
													name={folder.name}
													itemCount={cardCounts[folder.id] ?? 0}
													previewCards={previewCards[folder.id] ?? []}
													reordering={Boolean(dnd.drag)}
													dragging={dragGroupIds?.has(folder.id) ?? false}
													isSelected={isSelected}
													onSelect={(e) => handleSelect(e, folder.id)}
													showOpenAction={selectedIds.length > 0}
													insertion={
														dnd.insertion?.key === folder.id
															? dnd.insertion.position
															: null
													}
													dropActive={dnd.nestId === folder.id}
													onClick={(e) =>
														handleFolderClick(e, folder.id, () =>
															handleOpenFolderTile(folder.id),
														)
													}
													onOpen={handleOpenFolderTile}
													onNewSubfolder={onNewSubfolder}
													onDelete={onDeleteFolder}
													dragContainerId={folderId}
													previewInsertion={
														dnd.previewInsertion?.folderId === folder.id
															? {
																	targetCardId:
																		dnd.previewInsertion.targetCardId,
																	position: dnd.previewInsertion.position,
																}
															: null
													}
													refuseGroup={dnd.refuseGroup === folder.id}
												/>
											</GridCell>
										);
									}
									const card = cardById.get(ref.id);
									if (!card) return null;
									const isSelected =
										Boolean(inheritedFrom) || selectedIds.includes(card.id);
									return (
										<GridCell
											key={card.id}
											itemRef={{ kind: "card", id: card.id }}
											containerId={folderId}
											layout={Boolean(dnd.drag) || touchItemDrag.dragging}
											transition={reorderTransition}
											virtualRow={
												virtualized
													? Math.floor(index / gridMetrics.columns)
													: undefined
											}
											style={virtualCellStyle(index)}
											className="dial-cell"
										>
											<DialCard
												card={card}
												mediaDeferred={mediaDeferred}
												onDelete={onDelete}
												isSelected={isSelected}
												onClick={(e) => handleCardClick(e, card.id)}
												onSelect={(e) => handleSelect(e, card.id)}
												insertion={
													dnd.insertion?.key === card.id
														? dnd.insertion.position
														: null
												}
												combineActive={dnd.combineKey === card.id}
												dragging={dragGroupIds?.has(card.id) ?? false}
											/>
										</GridCell>
									);
								})}
					</motion.div>
				</AnimatePresence>
			</div>
		</section>
	);
}

/**
 * One grid cell: the motion wrapper is both the dnd-kit draggable (the
 * tile inside stays presentational) and the droppable the coordinator
 * resolves edge/center intent against. While the item is being renamed
 * the cell stops being draggable — the inline input owns the pointers,
 * same veto the old `draggable={false}` tile carried.
 */
function GridCell({
	itemRef,
	containerId,
	layout,
	transition,
	selected,
	dragging,
	virtualRow,
	style,
	className,
	children,
}: {
	itemRef: ItemRef;
	containerId: string;
	layout: boolean;
	transition: NonNullable<
		React.ComponentProps<typeof motion.div>["transition"]
	>;
	selected?: boolean;
	dragging?: boolean;
	virtualRow?: number;
	style?: CSSProperties;
	className?: string;
	children: ReactNode;
}) {
	const editing = useRenameStore((s) => s.isEditing(itemRef.kind, itemRef.id));
	const { ref: dragRef } = useDraggable({
		id: `grid-drag:${containerId}:${itemRef.kind}:${itemRef.id}`,
		data: { type: "grid-item", containerId, ref: itemRef },
		disabled: editing,
	});
	const { ref: dropRef } = useDroppable({
		id: `grid-drop:${containerId}:${itemRef.kind}:${itemRef.id}`,
		data: { type: "grid-item", containerId, ref: itemRef },
	});
	const setRefs = useCallback(
		(el: HTMLDivElement | null) => {
			dragRef(el);
			dropRef(el);
		},
		[dragRef, dropRef],
	);
	return (
		<motion.div
			ref={setRefs}
			layout={layout}
			transition={transition}
			className={className}
			style={style}
			data-selected={selected ? "true" : undefined}
			data-dragging={dragging ? "true" : undefined}
			data-marquee-id={itemRef.id}
			data-virtual-row={virtualRow}
			data-dnd-target-type="grid-item"
			data-dnd-container={containerId}
			data-dnd-kind={itemRef.kind}
			data-dnd-id={itemRef.id}
		>
			{children}
		</motion.div>
	);
}

/**
 * Memoized: Home renders up to three grids (current + pager neighbours)
 * and a folder change must not re-render mounted neighbour instances
 * whose props are unchanged — their internal store subscriptions still
 * update them independently. The pager commit rotation relies on this
 * staying cheap: at commit the neighbour instance rotates into the
 * current slot with identical data props (shared view cache), so the
 * only prop that changes identity is `navigation` — compared by value.
 */
export const DialGrid = memo(DialGridImpl, (prev, next) => {
	if (
		prev.navigation.direction !== next.navigation.direction ||
		prev.navigation.kind !== next.navigation.kind ||
		prev.navigation.instant !== next.navigation.instant
	) {
		return false;
	}
	const keys = Object.keys(next) as Array<keyof DialGridProps>;
	for (const key of keys) {
		if (key === "navigation") continue;
		if (!Object.is(prev[key], next[key])) return false;
	}
	return true;
});
