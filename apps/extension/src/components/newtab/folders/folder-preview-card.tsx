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
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { GridItemDragProps } from "../../../lib/dnd";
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
	dragProps?: GridItemDragProps;
	/** Specific preview target; takes precedence over the broad grid drop. */
	getPreviewDragProps?: (cardId: string) => GridItemDragProps;
	/** Spring-loaded target behavior for the stacked ninth preview slot. */
	stackDragProps?: Pick<
		GridItemDragProps,
		"onDragOver" | "onDragLeave" | "onDrop"
	>;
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
	dragProps,
	getPreviewDragProps,
	stackDragProps,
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
		.map((card, index) => (
		<motion.div
			key={card.id}
			layout={reordering ? "position" : false}
			transition={{ duration: 0.2, ease: EASE_OUT }}
			className="icon-folder-preview-motion-cell"
			{...(index === 8 && stackDragProps ? stackDragProps : {})}
		>
			{/* A mini icon is part of the folder tile, never a shortcut: clicking
				   it opens the folder like any other point of the tile, while the
				   drag props keep card-into-folder drops (including the spring-
				   loaded ninth slot) working. Keyboard stays on the tile button —
				   preview cells are intentionally not focusable. */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: the tile button owns the keyboard path; cells are not focusable */}
			{/* biome-ignore lint/a11y/noStaticElementInteractions: pointer-only surface forwarding the tile open/selection click */}
			<div
				className="icon-folder-preview-cell"
				onClick={onClick}
				{...getPreviewDragProps?.(card.id)}
				data-preview-insertion={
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
			</div>
		</motion.div>
	));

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
			draggable={
				dialLayout === "icon"
					? editing
						? false
						: (dragProps?.draggable ?? true)
					: dragProps
						? editing
							? false
							: dragProps.draggable
						: true
			}
			dragProps={{
				onDragStart:
					dialLayout === "icon" && !editing
						? dragProps?.onDragStart
						: editing
							? undefined
							: dragProps?.onDragStart,
				onDragEnd:
					dialLayout === "icon" ? dragProps?.onDragEnd : dragProps?.onDragEnd,
				onDragOver:
					dialLayout === "icon" ? dragProps?.onDragOver : dragProps?.onDragOver,
				onDragLeave:
					dialLayout === "icon"
						? dragProps?.onDragLeave
						: dragProps?.onDragLeave,
				onDrop: dialLayout === "icon" ? dragProps?.onDrop : dragProps?.onDrop,
			}}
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
