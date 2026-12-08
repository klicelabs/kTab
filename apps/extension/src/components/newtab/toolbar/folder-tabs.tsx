import { KtabToolbarPill } from "@ktab/ui/product/toolbar-pill";
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react";
import {
	type ActiveDrag,
	resolveDragRef,
	setActiveDrag,
	setDragData,
	type TabBox,
	tabDropTargetFor,
	tabGapIndex,
} from "../../../lib/dnd";
import { resolveDragGroup } from "../../../lib/drag-group";
import {
	beginGestureCapture,
	buildRenameEntry,
	clearFrozenDragGroup,
	freezeDragGroup,
} from "../../../lib/history-capture";
import type { ItemOrder } from "../../../lib/item-order";
import type { NavigationDirection } from "../../../lib/navigation";
import { useHistoryStore } from "../../../stores/history-store";
import { useRenameStore } from "../../../stores/rename-store";
import { useSelectionStore } from "../../../stores/selection-store";
import {
	type InsertPosition,
	useSetupStore,
} from "../../../stores/setup-store";
import type { Folder } from "../../../types";
import { InlineRenameInput } from "../../shared/inline-rename-input";
import { useAppearance, useGlassAppearance } from "../appearance-provider";
import { FolderContextMenu } from "./folder-context-menu";

interface FolderTabsProps {
	folders: Folder[];
	hiddenFolders: Folder[];
	activeRootId: string;
	/** Currently viewed folder id (drives redundant-Open removal by identity). */
	activeFolderId?: string;
	navigationDirection: NavigationDirection;
	/** Inline "+" affordance. Only true while the lane has room (no overflow). */
	showAddButton?: boolean;
	/** Narrow toolbar tier: pills cap tighter before the overflow takes them. */
	compact?: boolean;
	onAddRoot?: () => void;
	onAddFolder: (name: string) => string;
	onSelectFolder: (id: string) => void;
	onNewRootFolder?: () => void;
	onNewSubfolder?: (parentId: string) => void;
	onDeleteFolder?: (id: string) => void;
	/**
	 * Hover preview while a root is dragged across the gaps: writes the order
	 * array only (no legacy `order` reindex, no history). Called on every gap
	 * change, so it must stay cheap.
	 */
	onPreviewReorderFolders?: (
		draggedId: string,
		targetId: string,
		position: InsertPosition,
	) => void;
	/**
	 * The drop that ends a gap drag. This is the single history-worthy write
	 * for the whole gesture: it converges the legacy order fields, and the
	 * caller diffs it against the dragstart capture to produce one entry.
	 */
	onCommitReorderFolders?: (
		draggedId: string,
		targetId: string,
		position: InsertPosition,
	) => void;
	onDropCards?: (cardId: string, folderId: string) => void;
	onMoveFolders?: (folderId: string, targetFolderId: string) => void;
	/** Drop a non-root folder in a gap: hoist to root at that position. */
	onMoveFolderToRoot?: (
		folderId: string,
		targetId: string,
		position: InsertPosition,
	) => void;
	isRootFolder?: (id: string) => boolean;
	canNestFolder?: (folderId: string, targetFolderId: string) => boolean;
}

/** What the pointer over the bar currently means. */
type TabIntent =
	| { kind: "gap"; key: string; position: InsertPosition }
	| { kind: "nest"; id: string }
	/** Refused destination (itself or a descendant): cue, never a drop. */
	| { kind: "blocked"; id: string };

function sameIntent(a: TabIntent | null, b: TabIntent | null): boolean {
	if (a === b) return true;
	if (!a || !b || a.kind !== b.kind) return false;
	if (a.kind === "gap" && b.kind === "gap") {
		return a.key === b.key && a.position === b.position;
	}
	if (a.kind === "nest" && b.kind === "nest") return a.id === b.id;
	if (a.kind === "blocked" && b.kind === "blocked") return a.id === b.id;
	return false;
}

function cloneItemOrder(order: ItemOrder | undefined): ItemOrder {
	const copy: ItemOrder = {};
	for (const [container, keys] of Object.entries(order ?? {})) {
		copy[container] = [...keys];
	}
	return copy;
}

/** D4/NPD-4: arm the same-document gesture marker so grid drop sites accept
 *  a payload that started on the tab bar (see use-grid-dnd). */
function armGestureEpoch() {
	const scope = globalThis as { __ktabDndGestureEpoch?: number };
	scope.__ktabDndGestureEpoch = (scope.__ktabDndGestureEpoch ?? 0) + 1;
}

/**
 * Floating tab bar with spring-load dwell navigation and tab context menu.
 *
 * Drop intent is gap-based. The lane is split into the tabs themselves and
 * the gaps between them: a gap reorders root folders (roots move within the
 * top level, non-roots are hoisted to it), a tab body nests — persist first,
 * navigation second — and spring-load only arms while the pointer is over a
 * tab body. Gaps win even where they overlap a tab's padding, so the two
 * intents never compete for the same pixel.
 *
 * The bar owns every drop decision; the tabs only render the intent they are
 * handed. That is what keeps the "is this a gap or a tab?" question answered
 * once, in one place.
 */
export function FolderTabs({
	folders,
	hiddenFolders,
	activeRootId,
	activeFolderId,
	navigationDirection,
	showAddButton = false,
	compact = false,
	onAddRoot,
	onAddFolder,
	onSelectFolder,
	onNewRootFolder,
	onNewSubfolder,
	onDeleteFolder,
	onPreviewReorderFolders,
	onCommitReorderFolders,
	onDropCards,
	onMoveFolders,
	onMoveFolderToRoot,
	isRootFolder,
	canNestFolder,
}: FolderTabsProps) {
	const {
		isLiquid,
		resolvedDark,
		prefersContrastMore,
		cornerScale,
	} = useAppearance();
	const { glassParams } = useGlassAppearance();
	const sorted = [...folders].sort((a, b) => a.order - b.order);
	const barRef = useRef<HTMLDivElement | null>(null);
	const [intent, setIntent] = useState<TabIntent | null>(null);
	// The last preview we asked the store for, so scrubbing inside one gap
	// does not re-write the same order on every dragover.
	const lastPreview = useRef<string | null>(null);
	const selectedIds = useSelectionStore((s) => s.selectedIds);
	// A modifier-click toggles selection without navigating. The Tabs
	// primitive still fires onValueChange for the same click, so the flag
	// below absorbs exactly one navigation right after a toggle.
	const suppressNav = useRef(false);

	function handleSelectFolder(id: string) {
		if (suppressNav.current) {
			suppressNav.current = false;
			return;
		}
		onSelectFolder(id);
	}

	function handleToggleSelect(id: string) {
		suppressNav.current = true;
		// Tabs are always roots: selecting one enters (or stays in) the
		// roots domain, intentionally replacing any content selection.
		useSelectionStore.getState().toggle({ id, kind: "folder", sourceId: null });
	}

	function clearIntent() {
		lastPreview.current = null;
		setIntent((prev) => (prev === null ? prev : null));
	}

	// Backstop for a drag that ends outside the bar (window-level dragend, or
	// the source tab unmounting mid-gesture): the cue must never outlive it.
	useEffect(() => {
		if (typeof window === "undefined") return;
		const reset = () => {
			lastPreview.current = null;
			setIntent(null);
		};
		window.addEventListener("dragend", reset);
		window.addEventListener("drop", reset);
		return () => {
			window.removeEventListener("dragend", reset);
			window.removeEventListener("drop", reset);
		};
	}, []);

	/** Measure the lane in DOM order — the only geometry the gap model needs. */
	function readTabs(): TabBox[] {
		const root = barRef.current;
		if (!root) return [];
		const boxes: TabBox[] = [];
		for (const el of root.querySelectorAll<HTMLElement>("[data-tab-id]")) {
			const id = el.dataset.tabId;
			if (!id) continue;
			const rect = el.getBoundingClientRect();
			boxes.push({ id, left: rect.left, right: rect.right });
		}
		return boxes;
	}

	function nestIntent(dragged: ActiveDrag, targetId: string): TabIntent | null {
		if (canNestFolder && !canNestFolder(dragged.id, targetId)) {
			// Dropping a folder on itself or a descendant would build a cycle.
			// Say so on the target instead of silently refusing the drop.
			return { kind: "blocked", id: targetId };
		}
		return { kind: "nest", id: targetId };
	}

	function resolveIntent(
		clientX: number,
		dragged: ActiveDrag,
	): TabIntent | null {
		const tabs = readTabs();
		if (tabs.length === 0) return null;
		const target = tabDropTargetFor(clientX, tabs);
		if (!target) return null;

		if (dragged.kind === "card") {
			// Cards are not lane items, so they never reorder: the gap they
			// land in is simply the nearest tab to nest into.
			return nestIntent(
				dragged,
				target.kind === "gap" ? target.key : target.id,
			);
		}

		if (target.kind === "nest") return nestIntent(dragged, target.id);

		// Gap. Roots reorder within the top level; anything nested is hoisted
		// to it at this position. Neither touches the hierarchy below.
		if (isRootFolder?.(dragged.id) ?? true) {
			const from = tabs.findIndex((tab) => tab.id === dragged.id);
			const to = tabGapIndex(tabs, target);
			// Landing back where it started is not a move: no rail, no drop.
			if (from !== -1 && (to === from || to === from + 1)) return null;
		}
		return { kind: "gap", key: target.key, position: target.position };
	}

	function handleBarDragOver(e: DragEvent) {
		const dragged = resolveDragRef(e);
		if (!dragged?.id) return;
		const next = resolveIntent(e.clientX, dragged);

		if (!next) {
			// Nothing to do here: let the pointer read as "no drop" rather
			// than arming a gesture the drop would ignore.
			e.dataTransfer.dropEffect = "none";
			if (intent !== null) clearIntent();
			return;
		}

		e.preventDefault();
		e.dataTransfer.dropEffect = next.kind === "blocked" ? "none" : "move";

		if (next.kind === "gap" && (isRootFolder?.(dragged.id) ?? true)) {
			const stamp = `${dragged.id}|${next.key}|${next.position}`;
			if (lastPreview.current !== stamp) {
				lastPreview.current = stamp;
				onPreviewReorderFolders?.(dragged.id, next.key, next.position);
			}
		} else {
			lastPreview.current = null;
		}

		setIntent((prev) => (sameIntent(prev, next) ? prev : next));
	}

	function handleBarDragLeave(e: DragEvent) {
		const related = e.relatedTarget as Node | null;
		if (
			related &&
			e.currentTarget instanceof Node &&
			e.currentTarget.contains(related)
		) {
			return;
		}
		clearIntent();
	}

	function handleBarDrop(e: DragEvent) {
		const dragged = resolveDragRef(e);
		const next = dragged?.id ? resolveIntent(e.clientX, dragged) : null;
		clearIntent();
		setActiveDrag(null);
		if (!dragged?.id || !next || next.kind === "blocked") return;

		// Accepted: swallow it so the page-level drop handlers stay out of a
		// gesture the lane already resolved.
		e.preventDefault();
		e.stopPropagation();

		if (next.kind === "nest") {
			if (dragged.kind === "card") onDropCards?.(dragged.id, next.id);
			else onMoveFolders?.(dragged.id, next.id);
			return;
		}

		if (isRootFolder?.(dragged.id) ?? true) {
			onCommitReorderFolders?.(dragged.id, next.key, next.position);
		} else {
			onMoveFolderToRoot?.(dragged.id, next.key, next.position);
		}
	}

	const editingFolderId = useRenameStore((s) =>
		s.editing?.kind === "folder" ? s.editing.id : null,
	);
	const cancelRename = useRenameStore((s) => s.cancel);

	const pillFolders = sorted.map((folder) => ({
		id: folder.id,
		name: folder.name,
		active: folder.id === activeRootId,
		isActiveLocation: folder.id === (activeFolderId ?? activeRootId),
		selected: selectedIds.includes(folder.id),
		insertion:
			intent?.kind === "gap" && intent.key === folder.id
				? intent.position
				: null,
		nestActive: intent?.kind === "nest" && intent.id === folder.id,
		blocked: intent?.kind === "blocked" && intent.id === folder.id,
		editing: editingFolderId === folder.id,
		renameControl: (
			<InlineRenameInput
				value={folder.name}
				ariaLabel={`Rename folder ${folder.name}`}
				onCommit={(name) => {
					const store = useSetupStore.getState();
					const before = store.folders.find((f) => f.id === folder.id);
					store.updateFolder(folder.id, name);
					if (before && before.name !== name) {
						const entry = buildRenameEntry(before, { ...before, name });
						if (entry) useHistoryStore.getState().commit(entry);
					}
					cancelRename();
				}}
				onCancel={cancelRename}
				className="text-[13px]"
			/>
		),
		onDragStart: (e: DragEvent) => {
			// Store-owned gesture bookkeeping (history capture, frozen group,
			// same-document epoch) stays in the container.
			const tabDragSnapshot = useSetupStore.getState().itemOrder;
			void tabDragSnapshot;
			const setup = useSetupStore.getState();
			beginGestureCapture(setup.cards, setup.folders, setup.itemOrder);
			freezeDragGroup(
				resolveDragGroup(
					{ kind: "folder", id: folder.id },
					useSelectionStore.getState().items,
					setup.cards,
					setup.folders,
					setup.itemOrder,
				),
			);
			if (!useSelectionStore.getState().selectedIds.includes(folder.id)) {
				useSelectionStore.getState().clear();
			}
			armGestureEpoch();
			setDragData(e, "folder", folder.id);
		},
		onDragEnd: () => {
			setActiveDrag(null);
			clearFrozenDragGroup();
		},
		wrap: (node: React.ReactElement) => (
			<FolderContextMenu
				folder={folder}
				isLiquid={isLiquid}
				resolvedDark={resolvedDark}
				isActiveLocation={folder.id === (activeFolderId ?? activeRootId)}
				onSelectFolder={onSelectFolder}
				onNewRootFolder={onNewRootFolder}
				onNewSubfolder={onNewSubfolder}
				onDeleteFolder={onDeleteFolder}
			>
				{node}
			</FolderContextMenu>
		),
	}));

	const overflow = {
		folders: hiddenFolders.map(({ id, name }) => ({ id, name })),
		activeId: activeRootId,
		onSelectFolder,
		onAddFolder,
		rowMenu: (folderId: string, node: React.ReactElement) => {
			const folder = hiddenFolders.find((candidate) => candidate.id === folderId);
			if (!folder) return node;
			return (
				<FolderContextMenu
					folder={folder}
					isLiquid={isLiquid}
					resolvedDark={resolvedDark}
					isActiveLocation={folderId === activeRootId}
					onSelectFolder={onSelectFolder}
					onNewSubfolder={onNewSubfolder}
					onDeleteFolder={onDeleteFolder}
				>
					{node}
				</FolderContextMenu>
			);
		},
		editingId: editingFolderId,
		renameControl: (folder: { id: string; name: string }) => (
			<InlineRenameInput
				value={folder.name}
				ariaLabel={`Rename folder ${folder.name}`}
				onCommit={(name) => {
					const store = useSetupStore.getState();
					const before = store.folders.find((f) => f.id === folder.id);
					store.updateFolder(folder.id, name);
					if (before && before.name !== name) {
						const entry = buildRenameEntry(before, { ...before, name });
						if (entry) useHistoryStore.getState().commit(entry);
					}
					cancelRename();
				}}
				onCancel={cancelRename}
				className="text-[13px]"
			/>
		),
		onRowDragOver: (folderId: string, e: DragEvent) => {
			const dragged = resolveDragRef(e);
			if (!dragged?.id) return false;
			if (dragged.kind === "card") {
				e.preventDefault();
				e.dataTransfer.dropEffect = "move";
				return true;
			}
			if (
				dragged.id !== folderId &&
				(canNestFolder ? canNestFolder(dragged.id, folderId) : true)
			) {
				e.preventDefault();
				e.dataTransfer.dropEffect = "move";
				return true;
			}
			return false;
		},
		onRowDrop: (folderId: string, e: DragEvent) => {
			e.preventDefault();
			e.stopPropagation();
			setActiveDrag(null);
			const dragged = resolveDragRef(e);
			if (!dragged?.id || dragged.id === folderId) return;
			if (dragged.kind === "card") onDropCards?.(dragged.id, folderId);
			else {
				if (canNestFolder && !canNestFolder(dragged.id, folderId)) return;
				onMoveFolders?.(dragged.id, folderId);
			}
			onSelectFolder(folderId);
		},
	};

	return (
		<KtabToolbarPill
			folders={pillFolders}
			activeId={activeRootId}
			overflow={overflow}
			navigationDirection={navigationDirection}
			compact={compact}
			showAddButton={showAddButton}
			onAddRoot={onAddRoot}
			onSelectFolder={handleSelectFolder}
			onToggleSelect={handleToggleSelect}
			barRef={barRef}
			barHandlers={{
				onDragOver: handleBarDragOver,
				onDragLeave: handleBarDragLeave,
				onDrop: handleBarDrop,
			}}
			isLiquid={isLiquid}
			resolvedDark={resolvedDark}
			prefersContrastMore={prefersContrastMore}
			cornerScale={cornerScale}
			glassParams={glassParams}
		/>
	);
}
