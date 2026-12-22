import { Icon } from "@ktab/ui/icons/icon";
import { DURATION, EASE, SPRING } from "@ktab/ui/lib/motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type CSSProperties, useEffect, useMemo, useRef } from "react";
import {
	CARD_ASPECT_RATIO,
	CARD_WIDTH_FACTOR,
	GRID_GAP_PX,
} from "../../../lib/constants";
import type { GridItemDragProps } from "../../../lib/dnd";
import { iconGridConfig } from "../../../lib/icon-layout";
import { getOrderedRefs, type ItemOrder } from "../../../lib/item-order";
import { faviconUrl } from "../../../lib/url";
import { useFolderExpandStore } from "../../../stores/folder-expand-store";
import { useRenameStore } from "../../../stores/rename-store";
import { useSelectionStore } from "../../../stores/selection-store";
import { useSetupStore } from "../../../stores/setup-store";
import type { Card, Folder } from "../../../types";
import { DialCard } from "../dial-card";
import { GlassSurface } from "../toolbar/glass-surface";
import { FolderPreviewCard, type FolderPreviewItem } from "./folder-preview-card";

/**
 * Tiles inside the panel are a peek, not a second grid: no drag coordinator
 * mounts here. The disabled drag props keep the tiles' native surfaces
 * honest (same shapes as the grid, without draggable ghosts).
 */
const NO_DRAG_PROPS: GridItemDragProps = {
	draggable: false,
	onDragStart: () => {},
	onDragEnd: () => {},
	onDragOver: () => {},
	onDragLeave: () => {},
	onDrop: () => {},
};

interface FolderExpandOverlayProps {
	/** Full navigation into the folder (the title-row affordance). */
	onNavigateFolder: (id: string) => void;
}

/**
 * The macOS-style expanded folder: a constant backdrop-blur veil covers the
 * screen (only its opacity animates — the compositor reuses one cached blur
 * texture instead of re-convolving per frame), the folder card takes most
 * of the width, its height grows with the item rows (capped, scrolling
 * inside), and the folder title sits above the card, outside it. Esc and a
 * click on the veil close; opening a child folder replaces the panel.
 */
export function FolderExpandOverlay({
	onNavigateFolder,
}: FolderExpandOverlayProps) {
	const folderId = useFolderExpandStore((s) => s.folderId);
	const close = useFolderExpandStore((s) => s.close);
	const openExpand = useFolderExpandStore((s) => s.open);
	const folders = useSetupStore((s) => s.folders);
	const cards = useSetupStore((s) => s.cards);
	const itemOrder = useSetupStore((s) => s.itemOrder);
	const dialLayout = useSetupStore((s) => s.settings.dialLayout);
	const tileSize = useSetupStore((s) => s.settings.tileSize);
	const cardAspect = useSetupStore((s) => s.settings.cardAspect);
	const selectedIds = useSelectionStore((s) => s.selectedIds);
	const reduceMotion = useReducedMotion() ?? false;
	const panelRef = useRef<HTMLDivElement>(null);
	const returnFocusRef = useRef<HTMLElement | null>(null);

	const folder = folderId
		? (folders.find((candidate) => candidate.id === folderId) ?? null)
		: null;

	// A folder that disappears under the panel (delete, ungroup, sync)
	// closes it instead of presenting a ghost.
	useEffect(() => {
		if (folderId && !folder) close();
	}, [folder, folderId, close]);

	// Esc closes the panel before anything underneath answers it. Editable
	// targets keep their own Esc (inline rename cancels itself first).
	useEffect(() => {
		if (!folderId) return;
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				target.closest(
					'input, textarea, select, [contenteditable="true"]',
				)
			)
				return;
			event.preventDefault();
			event.stopPropagation();
			close();
		}
		window.addEventListener("keydown", onKeyDown, { capture: true });
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [folderId, close]);

	// Focus lands inside the dialog on open and returns to the invoking
	// tile on close; swapping to a child folder keeps the return target.
	useEffect(() => {
		if (folderId) {
			if (!returnFocusRef.current) {
				const active = document.activeElement;
				if (active instanceof HTMLElement) returnFocusRef.current = active;
			}
			panelRef.current?.focus({ preventScroll: true });
			return;
		}
		const target = returnFocusRef.current;
		returnFocusRef.current = null;
		if (target?.isConnected) target.focus({ preventScroll: true });
	}, [folderId]);

	const order: ItemOrder = itemOrder ?? {};
	const childRefs = useMemo(
		() =>
			folderId ? getOrderedRefs(folderId, folders, cards, order) : [],
		[folderId, folders, cards, order],
	);
	const cardById = useMemo(
		() => new Map(cards.map((card) => [card.id, card])),
		[cards],
	);
	const folderById = useMemo(
		() => new Map(folders.map((entry) => [entry.id, entry])),
		[folders],
	);
	const childFolders = useMemo(
		() =>
			childRefs.flatMap((ref) =>
				ref.kind === "folder" ? [folderById.get(ref.id)].filter(Boolean) : [],
			) as Folder[],
		[childRefs, folderById],
	);
	// Closed-folder previews for child tiles, built exactly like the home
	// grid's (first ten ordered cards, favicon fallback resolved).
	const previewCardsByFolder = useMemo(() => {
		const map: Record<string, FolderPreviewItem[]> = {};
		for (const child of childFolders) {
			map[child.id] = getOrderedRefs(child.id, folders, cards, order)
				.filter((ref) => ref.kind === "card")
				.map((ref) => cardById.get(ref.id))
				.filter((card): card is Card => card !== undefined)
				.slice(0, 10)
				.map((card) => ({
					id: card.id,
					url: card.url,
					thumbId: card.thumbId,
					favicon: card.favicon || faviconUrl(card.url),
				}));
		}
		return map;
	}, [childFolders, folders, cards, order, cardById]);
	const cardCounts = useMemo(() => {
		const counts: Record<string, number> = {};
		for (const card of cards) {
			counts[card.folderId] = (counts[card.folderId] ?? 0) + 1;
		}
		return counts;
	}, [cards]);

	const iconGrid = iconGridConfig(tileSize, false);
	const gridStyle: CSSProperties = {
		...(dialLayout === "card"
			? {
					// Fixed tracks, packed from the start like the macOS bar:
					// a few items sit at natural tile size instead of
					// stretching across the whole bar.
					gridTemplateColumns:
						"repeat(auto-fill, minmax(min(150px, 100%), 168px))",
					["--card-height-ratio" as string]: String(
						CARD_ASPECT_RATIO[cardAspect] ?? CARD_ASPECT_RATIO.vertical,
					),
					["--card-width-factor" as string]: String(
						CARD_WIDTH_FACTOR[cardAspect] ?? 1,
					),
				}
			: {
					gridTemplateColumns: `repeat(auto-fill, minmax(min(${iconGrid.cellWidth}px, 100%), ${iconGrid.cellWidth}px))`,
					["--icon-cell-w" as string]: `${iconGrid.cellWidth}px`,
					["--icon-cell-h" as string]: `${iconGrid.cellHeight}px`,
					["--icon-size" as string]: `${iconGrid.iconSize}px`,
					["--icon-favicon-size" as string]: `${iconGrid.faviconSize}px`,
					["--icon-column-gap" as string]: `${iconGrid.columnGap}px`,
					["--icon-row-gap" as string]: `${iconGrid.rowGap}px`,
					["--icon-label-gap" as string]: `${iconGrid.labelGap}px`,
					["--icon-folder-span" as string]: String(iconGrid.folderSpan),
				}),
	};

	function handleChildFolderClick(event: React.MouseEvent, id: string) {
		if (
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			useSelectionStore.getState().scope !== null
		) {
			event.preventDefault();
			event.stopPropagation();
			useSelectionStore.getState().toggle({
				id,
				kind: "folder",
				sourceId: folderId,
			});
		} else {
			openExpand(id);
		}
	}

	function handleChildCardClick(event: React.MouseEvent, card: Card) {
		if (event.detail === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey)
			return;
		if (
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			useSelectionStore.getState().scope !== null
		) {
			event.preventDefault();
			event.stopPropagation();
			useSelectionStore.getState().toggle({
				id: card.id,
				kind: "card",
				sourceId: card.folderId,
			});
		}
	}

	function handleNewSubfolder(parentId: string) {
		const id = useSetupStore.getState().addFolder("New Folder", parentId);
		useRenameStore.getState().begin({ kind: "folder", id });
	}

	const panelTransition = reduceMotion
		? { duration: DURATION.instant }
		: SPRING.depth;

	return (
		<AnimatePresence>
			{folderId && folder && (
				<motion.div
					key="folder-expand"
					className="fixed inset-0 z-[var(--speed-dial-layer-popover)] flex items-center justify-center p-4"
					role="dialog"
					aria-modal="true"
					aria-label={folder.name}
					data-folder-expand="true"
					initial={false}
				>
					{/* The veil: one constant blur texture, opacity-only motion. */}
					<motion.div
						className="absolute inset-0 bg-neutral-950/35 backdrop-blur-xl dark:bg-black/45"
						aria-hidden="true"
						data-folder-expand-backdrop="true"
						onClick={close}
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{
							duration: reduceMotion ? DURATION.instant : DURATION.navigation,
							ease: EASE.out,
						}}
					/>
					<motion.div
						ref={panelRef}
						tabIndex={-1}
						className="relative flex max-h-full w-full max-w-[min(92vw,1120px)] flex-col gap-5 outline-none"
						data-folder-expand-panel={folder.id}
						initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.96 }}
						animate={{ opacity: 1, scale: 1 }}
						exit={{
							opacity: 0,
							scale: reduceMotion ? 1 : 0.97,
							transition: {
								duration: reduceMotion ? DURATION.instant : DURATION.control,
								ease: EASE.out,
							},
						}}
						transition={panelTransition}
					>
						{/* Title outside the bar, centered like macOS; the way
						    into the folder as its own page stays a quiet
						    affordance on the right edge of the same row. */}
						<div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-1">
							<span aria-hidden="true" />
							<h2
								className="min-w-0 truncate text-center text-lg font-normal text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]"
								data-folder-expand-title="true"
							>
								{folder.name}
							</h2>
							<button
								type="button"
								className="inline-flex shrink-0 items-center gap-1.5 justify-self-end rounded-full bg-white/10 px-3 py-1.5 text-[13px] font-medium text-white backdrop-blur-md transition-colors duration-150 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
								onClick={() => {
									close();
									onNavigateFolder(folderId);
								}}
							>
								<Icon name="folder-open" size={14} aria-hidden="true" />
								Open folder
							</button>
						</div>
						<GlassSurface
							variant="surface"
							shape="panel"
							className="max-h-[min(72dvh,720px)] w-full flex-col items-stretch overflow-hidden"
						>
							<div className="max-h-[min(72dvh,720px)] overflow-y-auto overscroll-contain p-5">
								{childRefs.length === 0 ? (
									<p className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
										This folder is empty.
									</p>
								) : (
									<div
										className="grid justify-start"
										style={{
											...gridStyle,
											gap:
												dialLayout === "icon"
													? `${iconGrid.rowGap}px ${iconGrid.columnGap}px`
													: GRID_GAP_PX,
										}}
										data-folder-expand-grid="true"
									>
										{childRefs.map((ref) => {
											if (ref.kind === "folder") {
												const child = folderById.get(ref.id);
												if (!child) return null;
												return (
													<FolderPreviewCard
														key={child.id}
														id={child.id}
														name={child.name}
														itemCount={cardCounts[child.id] ?? 0}
														previewCards={
															previewCardsByFolder[child.id] ?? []
														}
														isSelected={
															selectedIds.includes(child.id)
														}
														showOpenAction={selectedIds.length > 0}
														onSelect={(event) => {
															event.preventDefault();
															event.stopPropagation();
															useSelectionStore.getState().toggle({
																id: child.id,
																kind: "folder",
																sourceId: folderId,
															});
														}}
														onClick={(event) =>
															handleChildFolderClick(event, child.id)
														}
														onOpen={openExpand}
														onNewSubfolder={handleNewSubfolder}
														onDelete={(id) =>
															useSetupStore.getState().deleteFolder(id)
														}
														dragProps={NO_DRAG_PROPS}
													/>
												);
											}
											const card = cardById.get(ref.id);
											if (!card) return null;
											return (
												<DialCard
													key={card.id}
													card={card}
													isSelected={selectedIds.includes(card.id)}
													onDelete={(id) =>
														useSetupStore.getState().deleteCard(id)
													}
													onClick={(event) =>
														handleChildCardClick(event, card)
													}
													onSelect={(event) => {
														event.preventDefault();
														event.stopPropagation();
														useSelectionStore.getState().toggle({
															id: card.id,
															kind: "card",
															sourceId: card.folderId,
														});
													}}
													dragProps={NO_DRAG_PROPS}
												/>
											);
										})}
									</div>
								)}
							</div>
						</GlassSurface>
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
