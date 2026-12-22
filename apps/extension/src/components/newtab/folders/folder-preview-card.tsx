import {
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
} from "@ktab/ui/components/motion/context-menu";
import { Icon } from "@ktab/ui/icons/icon";
import { EASE_OUT } from "@ktab/ui/lib/ease";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { KtabFolderTile } from "@ktab/ui/product/folder-tile";
import {
	glassDropdownItem,
	glassForeground,
	glassMenu,
} from "@ktab/ui/product/glass";
import { useDraggable, useDroppable } from "@dnd-kit/react";
import { motion } from "motion/react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { buildRenameEntry } from "../../../lib/history-capture";
import { ICON_FOLDER_PREVIEW_SLOTS } from "../../../lib/icon-layout";
import { cn } from "../../../lib/utils";
import { useHistoryStore } from "../../../stores/history-store";
import { useImageStore } from "../../../stores/image-store";
import { useMoveDialogStore } from "../../../stores/move-dialog-store";
import { useRenameStore } from "../../../stores/rename-store";
import { useSelectionStore } from "../../../stores/selection-store";
import { useSetupStore } from "../../../stores/setup-store";
import { InlineRenameInput } from "../../shared/inline-rename-input";
import { useAppearance } from "../appearance-provider";
import { IconAppTile } from "../icon-app-tile";
import { SelectionCheckbox } from "../selection-checkbox";
import { GlassSurface } from "../toolbar/glass-surface";

/** A single card's preview data for the folder mosaic. */
export interface FolderPreviewItem {
	id: string;
	url: string;
	thumbId: string | null;
	favicon: string;
}

interface FolderPreviewCardProps {
	/** Offscreen pager neighbour: no preview thumbnail reads yet. */
	mediaDeferred?: boolean;
	id: string;
	name: string;
	itemCount: number;
	previewCards: FolderPreviewItem[];
	reordering?: boolean;
	dragging?: boolean;
	isSelected?: boolean;
	/**
	 * During selection mode the body toggles selection, so an explicit
	 * sibling chevron opens the folder without touching selection.
	 */
	showOpenAction?: boolean;
	onClick?: (e: React.MouseEvent) => void;
	onSelect?: (e: React.MouseEvent) => void;
	onOpen: (id: string) => void;
	onNewSubfolder: (id: string) => void;
	onDelete: (id: string) => void;
	/**
	 * Grid container the drag coordinator registers preview cells under.
	 * Absent (expanded-folder peek) → preview cells are inert and never
	 * draggable, exactly like the old no-drag-props rendering.
	 */
	dragContainerId?: string;
	previewInsertion?: {
		targetCardId: string;
		position: "before" | "after";
	} | null;
	/** Live insertion marker drawn on the card's leading/trailing edge. */
	insertion?: "before" | "after" | null;
	/** Highlight: a dragged item hovers the body — drop moves it inside. */
	dropActive?: boolean;
	/**
	 * H7/P2 (decisão A): the hovered preview refuses this drag — a
	 * multi-item group cannot be positioned inside a folder preview.
	 */
	refuseGroup?: boolean;
	className?: string;
}

export function FolderPreviewCard({
	mediaDeferred = false,
	id,
	name,
	itemCount,
	previewCards,
	reordering = false,
	dragging,
	isSelected = false,
	showOpenAction = false,
	onClick,
	onSelect,
	onOpen,
	onNewSubfolder,
	onDelete,
	dragContainerId,
	previewInsertion,
	insertion = null,
	dropActive = false,
	refuseGroup = false,
	className,
}: FolderPreviewCardProps) {
	const { isLiquid, resolvedDark } = useAppearance();
	const dialLayout = useSetupStore((s) => s.settings.dialLayout);
	// The opt-in glass pane is shared with the app tiles (Icon mode only).
	const tileSurface = useSetupStore((s) => s.settings.iconTileSurface);

	// Ungroup needs a parent grid to receive the children; root folders
	// (parentId null) have none for their cards, so the item hides there.
	const canUngroup = useSetupStore((s) => {
		const folder = s.folders.find((candidate) => candidate.id === id);
		return folder ? (folder.parentId ?? null) !== null : false;
	});

	const editing = useRenameStore((s) => s.isEditing("folder", id));
	const beginRename = useRenameStore((s) => s.begin);
	const cancelRename = useRenameStore((s) => s.cancel);
	const openMoveDialog = useMoveDialogStore((s) => s.open);

	const hasPreviews = previewCards.length > 0;

	function handleCommitRename(next: string) {
		const store = useSetupStore.getState();
		const before = store.folders.find((f) => f.id === id);
		store.updateFolder(id, next);
		if (before && before.name !== next) {
			const entry = buildRenameEntry(before, { ...before, name: next });
			if (entry) useHistoryStore.getState().commit(entry);
		}
		cancelRename();
	}

	// Exactly the real items, never placeholder cells: a folder with two
	// items shows two mini tiles, centered in the tile face.
	const cardPreviews = previewCards
		.slice(0, 4)
		.map((card) => (
			<FolderMiniTile key={card.id} card={card} mediaDeferred={mediaDeferred} />
		));

	const iconPreviews = previewCards
		.slice(0, ICON_FOLDER_PREVIEW_SLOTS)
		.map((card, index) => {
			// A mini icon is part of the folder tile, never a shortcut: clicking
			// it opens the folder like any other point of the tile, while the
			// preview cell (draggable + droppable under the coordinator) keeps
			// card-into-folder drops — including the spring-loaded ninth slot,
			// whose wrapper is the stack droppable — working. Keyboard stays on
			// the tile button: preview cells are intentionally not focusable.
			const cell = (
				<PreviewGridCell
					containerId={dragContainerId ?? ""}
					enabled={Boolean(dragContainerId)}
					folderId={id}
					cardId={card.id}
					onClick={onClick}
					insertion={
						previewInsertion?.targetCardId === card.id
							? previewInsertion.position
							: undefined
					}
				>
					{/* Same verdict AND presentation as the loose tile: minis never
					    receive the stored favicon as an override in any scheme
					    (data: short-circuits the resolver; http freezes the
					    baseline) — the hook decides from the full ladder. */}
					<IconAppTile url={card.url} favicon="" mini />
				</PreviewGridCell>
			);
			return (
				<motion.div
					key={card.id}
					layout={reordering ? "position" : false}
					transition={{ duration: 0.2, ease: EASE_OUT }}
					className="icon-folder-preview-motion-cell"
				>
					{index === 8 && dragContainerId ? (
						<FolderStackSlot
							containerId={dragContainerId}
							folderId={id}
							sourceCardId={card.id}
						>
							{cell}
						</FolderStackSlot>
					) : (
						cell
					)}
				</motion.div>
			);
		});

	function handleCardKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
		if (e.key === "Enter" && !editing) {
			e.preventDefault();
			if (showOpenAction) {
				const folder = useSetupStore
					.getState()
					.folders.find((candidate) => candidate.id === id);
				useSelectionStore.getState().toggle({
					id,
					kind: "folder",
					sourceId: folder?.parentId ?? null,
				});
			} else {
				onOpen(id);
			}
		}
	}

	function handleFolderKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			e.currentTarget.click();
		}
	}

	const nameControl = editing ? (
		<InlineRenameInput
			value={name}
			ariaLabel={`Rename folder ${name}`}
			onCommit={handleCommitRename}
			onCancel={cancelRename}
			className={cn(
				dialLayout === "icon" && "icon-label",
				dialLayout === "icon" && tileSurface && "icon-label-glass",
			)}
		/>
	) : undefined;

	return (
		<KtabFolderTile
			variant={dialLayout === "icon" ? "icon" : "card"}
			name={name}
			itemCount={itemCount}
			previews={cardPreviews}
			iconPreviews={iconPreviews}
			iconPreviewCount={previewCards.length}
			theme={isLiquid ? "glass" : "flat"}
			selected={isSelected}
			dragging={dragging}
			dropActive={dropActive}
			refuseGroup={refuseGroup}
			reordering={reordering}
			editing={editing}
			showOpenAction={showOpenAction}
			insertion={insertion}
			tileSurface={dialLayout === "icon" && tileSurface}
			ariaLabel={
				editing
					? `Rename folder ${name}`
					: `${showOpenAction ? "Select" : "Open"} folder ${name}${isSelected ? ", selected" : ""}`
			}
			onClick={onClick}
			onKeyDown={
				dialLayout === "icon" ? handleFolderKeyDown : handleCardKeyDown
			}
			selectionControl={
				!editing && onSelect ? (
					<SelectionCheckbox
						checked={isSelected}
						label={`folder ${name}`}
						onSelect={onSelect}
					/>
				) : undefined
			}
			nameControl={nameControl}
			iconWrapper={
				tileSurface
					? (node) => (
							<GlassSurface
								variant="tile"
								shape="surface"
								className="icon-glass-tile"
							>
								{node}
							</GlassSurface>
						)
					: undefined
			}
			openControl={
				showOpenAction && !editing ? (
					<button
						type="button"
						aria-label={`Open folder ${name}`}
						title={`Open ${name}`}
						onClick={() => onOpen(id)}
						className={cn(
							"absolute right-1 bottom-[3px] z-30 inline-flex size-6 items-center justify-center rounded-full transition-[background-color,color] duration-150 hover:bg-black/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ktab-accent)]",
							isLiquid ? glassForeground() : "text-flat-ink",
							"dark:hover:bg-white/15",
						)}
					>
						<Icon name="chevron-right" size={14} aria-hidden="true" />
					</button>
				) : undefined
			}
			menuContent={
				<ContextMenuContent className={glassMenu(isLiquid, resolvedDark)}>
					<ContextMenuItem
						className={glassDropdownItem(isLiquid, resolvedDark, {
							pillOwned: true,
						})}
						onSelect={() => onOpen(id)}
					>
						<Icon name="folder" size={14} />
						Open
					</ContextMenuItem>
					<ContextMenuItem
						className={glassDropdownItem(isLiquid, resolvedDark, {
							pillOwned: true,
						})}
						onSelect={() => onNewSubfolder(id)}
					>
						<Icon name="folder-plus" size={14} />
						New subfolder
					</ContextMenuItem>
					<ContextMenuItem
						className={glassDropdownItem(isLiquid, resolvedDark, {
							pillOwned: true,
						})}
						onSelect={() => beginRename({ kind: "folder", id })}
					>
						<Icon name="pencil" size={14} />
						Rename
					</ContextMenuItem>
					<ContextMenuItem
						className={glassDropdownItem(isLiquid, resolvedDark, {
							pillOwned: true,
						})}
						onSelect={() => {
							const folder = useSetupStore
								.getState()
								.folders.find((f) => f.id === id);
							useSelectionStore.getState().toggle({
								id,
								kind: "folder",
								sourceId: folder?.parentId ?? null,
							});
						}}
					>
						<Icon name="check-square" size={14} />
						Select
					</ContextMenuItem>
					<ContextMenuItem
						className={glassDropdownItem(isLiquid, resolvedDark, {
							pillOwned: true,
						})}
						onSelect={() => {
							const selected = useSelectionStore.getState().selectedIds;
							openMoveDialog(selected.includes(id) ? selected : [id]);
						}}
					>
						<Icon name="folder" size={14} />
						Move to…
					</ContextMenuItem>
					{canUngroup && (
						<ContextMenuItem
							className={glassDropdownItem(isLiquid, resolvedDark, {
								pillOwned: true,
							})}
							onSelect={() => useSetupStore.getState().ungroupFolder(id)}
						>
							<Icon name="ungroup" size={14} />
							Ungroup
						</ContextMenuItem>
					)}
					<ContextMenuSeparator />
					<ContextMenuItem
						className={glassDropdownItem(isLiquid, resolvedDark, {
							pillOwned: true,
						})}
						tone="destructive"
						onSelect={() => onDelete(id)}
					>
						<Icon name="trash" size={14} />
						Delete
					</ContextMenuItem>
				</ContextMenuContent>
			}
		/>
	);
}

function FolderMiniTile({
	card,
	mediaDeferred = false,
}: {
	card: FolderPreviewItem;
	mediaDeferred?: boolean;
}) {
	const getThumbnail = useImageStore((s) => s.getThumbnail);
	const [thumbUrl, setThumbUrl] = useState<string | null>(null);

	useEffect(() => {
		if (mediaDeferred) return;
		let active = true;
		if (card.thumbId) {
			getThumbnail(card.thumbId).then((url) => {
				if (active) setThumbUrl(url);
			});
		}
		return () => {
			active = false;
		};
	}, [card.thumbId, getThumbnail, mediaDeferred]);

	// Missing screenshots sit on the design-system card surface (bg-card
	// token, dark/light aware) instead of a per-url decorative gradient.
	return (
		<div
			className={cn(
				"relative flex size-full items-center justify-center overflow-hidden bg-card",
				ktabShape("thumbnail"),
			)}
		>
			{thumbUrl ? (
				<img
					src={thumbUrl}
					alt=""
					draggable={false}
					className="absolute inset-0 size-full object-cover object-center"
				/>
			) : (
				<img
					src={card.favicon}
					alt=""
					draggable={false}
					className="size-3.5 rounded-[3px] object-contain"
					onError={(e) => {
						e.currentTarget.style.display = "none";
					}}
				/>
			)}
		</div>
	);
}

/**
 * One icon-mode preview cell: draggable (drag the card out of the
 * preview) and droppable (insert a dragged card at this cell's edge).
 * Specific preview targets beat the broad folder/grid drop because the
 * coordinator hit-tests the deepest stamped element first.
 */
function PreviewGridCell({
	containerId,
	enabled,
	folderId,
	cardId,
	onClick,
	insertion,
	children,
}: {
	containerId: string;
	enabled: boolean;
	folderId: string;
	cardId: string;
	onClick?: (e: React.MouseEvent) => void;
	insertion?: "before" | "after";
	children: ReactNode;
}) {
	const { ref: dragRef } = useDraggable({
		id: `preview-drag:${containerId}:${folderId}:${cardId}`,
		data: {
			type: "preview-item",
			containerId,
			folderId,
			ref: { kind: "card", id: cardId },
		},
		disabled: !enabled,
	});
	const { ref: dropRef } = useDroppable({
		id: `preview-drop:${containerId}:${folderId}:${cardId}`,
		data: { type: "preview-item", containerId, folderId, cardId },
		disabled: !enabled,
	});
	const setRefs = useCallback(
		(el: HTMLDivElement | null) => {
			dragRef(el);
			dropRef(el);
		},
		[dragRef, dropRef],
	);
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: the tile button owns the keyboard path; cells are not focusable
		// biome-ignore lint/a11y/noStaticElementInteractions: pointer-only surface forwarding the tile open/selection click
		<div
			ref={setRefs}
			className="icon-folder-preview-cell"
			onClick={onClick}
			data-dnd-target-type={enabled ? "preview-item" : undefined}
			data-dnd-container={enabled ? containerId : undefined}
			data-dnd-folder-id={enabled ? folderId : undefined}
			data-dnd-card-id={enabled ? cardId : undefined}
			data-preview-insertion={insertion}
		>
			{children}
		</div>
	);
}

/**
 * The stacked ninth preview slot's wrapper: the broad nest + spring-load
 * target behind the specific preview cell (the cell wins inside its own
 * box, the wrapper owns the slot margins — the old stopPropagation
 * layering, now resolved by deepest hit-test).
 */
function FolderStackSlot({
	containerId,
	folderId,
	sourceCardId,
	children,
}: {
	containerId: string;
	folderId: string;
	sourceCardId?: string;
	children: ReactNode;
}) {
	const { ref } = useDroppable({
		id: `stack-drop:${containerId}:${folderId}`,
		data: { type: "folder-stack", containerId, folderId, sourceCardId },
	});
	return (
		<div
			ref={ref}
			className="contents"
			data-dnd-target-type="folder-stack"
			data-dnd-container={containerId}
			data-dnd-folder-id={folderId}
			data-dnd-source-card-id={sourceCardId}
		>
			{children}
		</div>
	);
}
