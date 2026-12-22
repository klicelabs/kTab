import {
	Carousel,
	type CarouselApi,
	CarouselContent,
	CarouselItem,
} from "@ktab/ui/components/carousel";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@ktab/ui/components/dropdown-menu";
import { Icon } from "@ktab/ui/icons/icon";
import {
	glassDropdownItem,
	glassForeground,
	glassMenu,
} from "@ktab/ui/product/glass";
import {
	type CSSProperties,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useMeasuredWidth } from "../../../hooks/use-measured-width";
import {
	CARD_ASPECT_RATIO,
	CARD_WIDTH_FACTOR,
	GRID_GAP_PX,
} from "../../../lib/constants";
import { folderOpenActionFor } from "../../../lib/folder-expand";
import { getBreadcrumb } from "../../../lib/folder-tree";
import { fitColumnCount } from "../../../lib/grid-fit";
import { iconGridConfig } from "../../../lib/icon-layout";
import {
	getOrderedRefs,
	type ItemOrder,
	type ItemRef,
	ROOT_CONTAINER,
} from "../../../lib/item-order";
import {
	paginateLaunchpadItems,
	sortLaunchpadRefs,
} from "../../../lib/launchpad";
import { openLinkWithMode } from "../../../lib/link-open-mode";
import { createSearchIndex } from "../../../lib/search-index";
import { faviconUrl } from "../../../lib/url";
import { cn } from "../../../lib/utils";
import { useFolderExpandStore } from "../../../stores/folder-expand-store";
import { useLaunchpadStore } from "../../../stores/launchpad-store";
import { useRenameStore } from "../../../stores/rename-store";
import { useSelectionStore } from "../../../stores/selection-store";
import { useSetupStore } from "../../../stores/setup-store";
import type { Card } from "../../../types";
import { useAppearance } from "../appearance-provider";
import { DialCard } from "../dial-card";
import {
	FolderPreviewCard,
	type FolderPreviewItem,
} from "../folders/folder-preview-card";
import { LaunchpadWindow } from "./launchpad-window";

interface LaunchpadViewProps {
	/** Full navigation into a folder (navigate behavior / Open folder). */
	onNavigateFolder: (id: string) => void;
	/** Open Settings at a pane (the ellipsis menu's Settings entry). */
	onOpenSettings: (pane: "appearance") => void;
}

/**
 * The Launchpad content: search pill with its ellipsis menu, the item
 * grid (paged embla carousel or vertical scroll), and page indicators.
 * Tiles are the dashboard's own DialCard / FolderPreviewCard — same
 * open, selection, rename and context-menu behavior as the grid and
 * the expanded-folder panel — presented over the setup, never a copy
 * of it. Filtering reuses the shared search index; probed results rank
 * above the sort projection while a query is active.
 *
 * Dragging tiles to reorder stays on the dashboard grid (and in the
 * expanded-folder panel's peek tiles, which are likewise drag-free):
 * a paged carousel cannot also be a tile drag surface without the two
 * gestures fighting over the same pointer travel.
 */
export function LaunchpadView({
	onNavigateFolder,
	onOpenSettings,
}: LaunchpadViewProps) {
	const { isLiquid, resolvedDark } = useAppearance();
	const folders = useSetupStore((s) => s.folders);
	const cards = useSetupStore((s) => s.cards);
	const itemOrder = useSetupStore((s) => s.itemOrder);
	const activeFolderId = useSetupStore((s) => s.activeFolderId);
	const dialLayout = useSetupStore((s) => s.settings.dialLayout);
	const tileSize = useSetupStore((s) => s.settings.tileSize);
	const cardAspect = useSetupStore((s) => s.settings.cardAspect);
	const folderOpenBehavior = useSetupStore(
		(s) => s.settings.folderOpenBehavior,
	);
	const presentation = useSetupStore((s) => s.settings.launchpadPresentation);
	const browsingStyle = useSetupStore((s) => s.settings.launchpadBrowsingStyle);
	const sort = useSetupStore((s) => s.settings.launchpadSort);
	const iconGrid = useSetupStore((s) => s.settings.launchpadIconGrid);
	const openInNewTab = useSetupStore((s) => s.settings.openInNewTab);
	const linkOpenMode = useSetupStore((s) => s.settings.linkOpenMode);
	const updateSettings = useSetupStore((s) => s.updateSettings);
	const selectedIds = useSelectionStore((s) => s.selectedIds);
	const contextFolderId = useLaunchpadStore((s) => s.contextFolderId);
	const setContextFolderId = useLaunchpadStore((s) => s.setContextFolderId);
	const closeLaunchpad = useLaunchpadStore((s) => s.close);

	const [query, setQuery] = useState("");
	const [selectedPage, setSelectedPage] = useState(0);
	const isPaged = browsingStyle === "paged";

	const order: ItemOrder = itemOrder ?? {};
	const folderById = useMemo(
		() => new Map(folders.map((folder) => [folder.id, folder])),
		[folders],
	);
	const cardById = useMemo(
		() => new Map(cards.map((card) => [card.id, card])),
		[cards],
	);
	// The presented folder: the session context (window category tabs),
	// falling back to the dashboard's active folder when it vanished.
	const contextId =
		contextFolderId && folderById.has(contextFolderId)
			? contextFolderId
			: activeFolderId;

	const contextRefs = useMemo(
		() => getOrderedRefs(contextId, folders, cards, order),
		[contextId, folders, cards, order],
	);
	const nameOfRef = useCallback(
		(ref: ItemRef): string =>
			ref.kind === "folder"
				? (folderById.get(ref.id)?.name ?? "")
				: (cardById.get(ref.id)?.title ?? ""),
		[folderById, cardById],
	);
	// One shared search index over the whole setup (lib/search-index):
	// the Launchpad filter never re-implements matching or ranking.
	const searchIndex = useMemo(
		() => createSearchIndex(cards, folders),
		[cards, folders],
	);
	const displayRefs = useMemo<ItemRef[]>(() => {
		const q = query.trim();
		if (!q) return sortLaunchpadRefs(contextRefs, sort, nameOfRef);
		const ranked = searchIndex(q);
		return [
			...ranked.folders.map((folder) => ({
				kind: "folder" as const,
				id: folder.id,
			})),
			...ranked.sites.map((card) => ({ kind: "card" as const, id: card.id })),
		];
	}, [query, searchIndex, contextRefs, sort, nameOfRef]);
	const iconGridMetrics = iconGridConfig(tileSize, false);
	// Paged columns fit the measured viewport (the dashboard grid's own
	// fitColumnCount): the setting caps the page, the available width
	// decides how many icon cells actually fit — on a phone width the
	// fixed-size icon tiles would otherwise overflow their cells and
	// overlap. Pre-measurement (null width) keeps the setting verbatim.
	const [viewportRef, viewportWidth] = useMeasuredWidth<HTMLDivElement>({
		contentBox: true,
	});
	const effectiveCols =
		dialLayout === "icon" && viewportWidth
			? fitColumnCount(
					viewportWidth - (viewportWidth >= 768 ? 80 : 48),
					iconGridMetrics.cellWidth,
					iconGridMetrics.columnGap,
					iconGrid.cols,
				)
			: iconGrid.cols;
	const pages = useMemo(
		() =>
			isPaged
				? paginateLaunchpadItems(displayRefs, {
						rows: iconGrid.rows,
						cols: effectiveCols,
					})
				: [displayRefs],
		[isPaged, displayRefs, iconGrid.rows, effectiveCols],
	);
	// Closed-folder previews for tile faces, built exactly like the home
	// grid's and the expanded panel's (first ten ordered cards).
	const previewCardsByFolder = useMemo(() => {
		const map: Record<string, FolderPreviewItem[]> = {};
		for (const ref of displayRefs) {
			if (ref.kind !== "folder") continue;
			map[ref.id] = getOrderedRefs(ref.id, folders, cards, order)
				.filter((entry) => entry.kind === "card")
				.map((entry) => cardById.get(entry.id))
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
	}, [displayRefs, folders, cards, order, cardById]);
	const cardCounts = useMemo(() => {
		const counts: Record<string, number> = {};
		for (const card of cards) {
			counts[card.folderId] = (counts[card.folderId] ?? 0) + 1;
		}
		return counts;
	}, [cards]);
	const roots = useMemo(
		() =>
			getOrderedRefs(ROOT_CONTAINER, folders, cards, order)
				.filter((ref) => ref.kind === "folder")
				.flatMap((ref) => {
					const folder = folderById.get(ref.id);
					return folder ? [folder] : [];
				}),
		[folders, cards, order, folderById],
	);
	const activeRootId = getBreadcrumb(folders, contextId)[0]?.id ?? null;

	// Paged carousel: the shared @ktab/ui Carousel (embla under the
	// hood — the one carousel owner, per DECISIONS D7; the extension
	// never depends on embla directly). One slide per icon-grid page,
	// dots follow the selected snap.
	const [emblaApi, setEmblaApi] = useState<CarouselApi>(undefined);
	const setCarouselApi = useCallback((api: CarouselApi) => {
		setEmblaApi(api);
	}, []);
	useEffect(() => {
		if (!emblaApi) return;
		const onSelect = () => setSelectedPage(emblaApi.selectedScrollSnap());
		emblaApi.on("select", onSelect);
		emblaApi.on("reInit", onSelect);
		onSelect();
		return () => {
			emblaApi.off("select", onSelect);
			emblaApi.off("reInit", onSelect);
		};
	}, [emblaApi]);
	// Pages changed (query, context, grid size): let embla re-measure
	// its snaps and restart from the first page.
	const pagesRef = useRef<ItemRef[][]>(pages);
	useEffect(() => {
		if (pagesRef.current !== pages) {
			pagesRef.current = pages;
			emblaApi?.reInit();
		}
	}, [pages, emblaApi]);

	const clampedPage =
		pages.length === 0 ? 0 : Math.min(selectedPage, pages.length - 1);

	const gridStyle: CSSProperties = {
		...(dialLayout === "card"
			? {
					gridTemplateColumns: isPaged
						? `repeat(${effectiveCols}, minmax(0, 1fr))`
						: "repeat(auto-fill, minmax(min(150px, 100%), 168px))",
					["--card-height-ratio" as string]: String(
						CARD_ASPECT_RATIO[cardAspect] ?? CARD_ASPECT_RATIO.vertical,
					),
					["--card-width-factor" as string]: String(
						CARD_WIDTH_FACTOR[cardAspect] ?? 1,
					),
				}
			: {
					gridTemplateColumns: isPaged
						? `repeat(${effectiveCols}, minmax(0, 1fr))`
						: `repeat(auto-fill, minmax(min(${iconGridMetrics.cellWidth}px, 100%), ${iconGridMetrics.cellWidth}px))`,
					["--icon-cell-w" as string]: `${iconGridMetrics.cellWidth}px`,
					["--icon-cell-h" as string]: `${iconGridMetrics.cellHeight}px`,
					["--icon-size" as string]: `${iconGridMetrics.iconSize}px`,
					["--icon-favicon-size" as string]: `${iconGridMetrics.faviconSize}px`,
					["--icon-column-gap" as string]: `${iconGridMetrics.columnGap}px`,
					["--icon-row-gap" as string]: `${iconGridMetrics.rowGap}px`,
					["--icon-label-gap" as string]: `${iconGridMetrics.labelGap}px`,
					["--icon-folder-span" as string]: String(iconGridMetrics.folderSpan),
				}),
	};
	const gridGap =
		dialLayout === "icon"
			? `${iconGridMetrics.rowGap}px ${iconGridMetrics.columnGap}px`
			: GRID_GAP_PX;

	function handleNavigateFolder(id: string) {
		closeLaunchpad();
		onNavigateFolder(id);
	}

	function handleFolderOpen(id: string) {
		if (folderOpenActionFor(folderOpenBehavior) === "expand") {
			useFolderExpandStore.getState().open(id);
		} else {
			handleNavigateFolder(id);
		}
	}

	function handleFolderClick(
		event: React.MouseEvent,
		id: string,
		sourceId: string,
	) {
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
				sourceId,
			});
		} else {
			handleFolderOpen(id);
		}
	}

	function handleCardClick(event: React.MouseEvent, card: Card) {
		if (
			event.detail === 0 &&
			!event.ctrlKey &&
			!event.metaKey &&
			!event.shiftKey
		)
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

	function renderRef(ref: ItemRef) {
		if (ref.kind === "folder") {
			const folder = folderById.get(ref.id);
			if (!folder) return null;
			return (
				<FolderPreviewCard
					key={folder.id}
					id={folder.id}
					name={folder.name}
					itemCount={cardCounts[folder.id] ?? 0}
					previewCards={previewCardsByFolder[folder.id] ?? []}
					isSelected={selectedIds.includes(folder.id)}
					showOpenAction={selectedIds.length > 0}
					onSelect={(event) => {
						event.preventDefault();
						event.stopPropagation();
						useSelectionStore.getState().toggle({
							id: folder.id,
							kind: "folder",
							sourceId: contextId,
						});
					}}
					onClick={(event) => handleFolderClick(event, folder.id, contextId)}
					onOpen={handleFolderOpen}
					onNewSubfolder={handleNewSubfolder}
					onDelete={(id) => useSetupStore.getState().deleteFolder(id)}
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
				onDelete={(id) => useSetupStore.getState().deleteCard(id)}
				onClick={(event) => handleCardClick(event, card)}
				onSelect={(event) => {
					event.preventDefault();
					event.stopPropagation();
					useSelectionStore.getState().toggle({
						id: card.id,
						kind: "card",
						sourceId: card.folderId,
					});
				}}
			/>
		);
	}

	const searchEmpty = query.trim().length > 0 && displayRefs.length === 0;

	const gridArea =
		displayRefs.length === 0 ? (
			<div
				className="flex h-full items-center justify-center px-6"
				role="status"
				data-launchpad-empty="true"
			>
				<p
					className={cn(
						"text-sm",
						presentation === "fullscreen"
							? "text-white/80 drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]"
							: "text-neutral-500 dark:text-neutral-400",
					)}
				>
					{searchEmpty
						? `No results for “${query.trim()}”.`
						: "This folder is empty."}
				</p>
			</div>
		) : isPaged ? (
			<div ref={viewportRef} className="flex min-h-0 flex-1 flex-col">
				<Carousel
					opts={{ loop: false, align: "start", containScroll: "trimSnaps" }}
					setApi={setCarouselApi}
					className="min-h-0 flex-1"
					data-launchpad-viewport="true"
				>
					<CarouselContent>
						{pages.map((page, pageIndex) => (
							<CarouselItem
								key={
									page[0]
										? `${page[0].kind}:${page[0].id}`
										: `page-${pageIndex}`
								}
								className="min-w-0 basis-full overflow-hidden px-6 py-4 md:px-10"
								data-launchpad-page={pageIndex}
							>
								<div
									className="grid content-start justify-start"
									style={{ ...gridStyle, gap: gridGap }}
									data-launchpad-grid="true"
								>
									{page.map(renderRef)}
								</div>
							</CarouselItem>
						))}
					</CarouselContent>
				</Carousel>
			</div>
		) : (
			<div
				className="h-full min-h-0 overflow-y-auto overscroll-contain px-6 py-3 md:px-10"
				data-launchpad-scroll="true"
			>
				<div
					className="grid justify-start"
					style={{ ...gridStyle, gap: gridGap }}
					data-launchpad-grid="true"
				>
					{displayRefs.map(renderRef)}
				</div>
			</div>
		);

	const dots =
		isPaged && pages.length > 1 ? (
			<div
				className="flex items-center gap-2"
				role="tablist"
				aria-label="Launchpad pages"
				data-launchpad-dots="true"
			>
				{pages.map((_, index) => {
					const selected = index === clampedPage;
					return (
						<button
							key={
								pages[index][0]
									? `${pages[index][0].kind}:${pages[index][0].id}`
									: `dot-${index}`
							}
							type="button"
							role="tab"
							aria-selected={selected}
							aria-current={selected ? "true" : undefined}
							aria-label={`Go to page ${index + 1}`}
							data-launchpad-dot={index}
							onClick={() => {
								setSelectedPage(index);
								emblaApi?.scrollTo(index);
							}}
							className={cn(
								"size-2 rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80",
								presentation === "fullscreen"
									? selected
										? "bg-white"
										: "bg-white/40 hover:bg-white/70"
									: selected
										? "bg-neutral-900 dark:bg-white"
										: "bg-neutral-900/25 hover:bg-neutral-900/50 dark:bg-white/30 dark:hover:bg-white/60",
							)}
						/>
					);
				})}
			</div>
		) : null;

	const menuLabelClass = cn(
		"px-3 py-1.5 font-normal text-[12px]",
		isLiquid ? glassForeground("secondary") : "text-flat-ink-muted",
	);
	const menuItemClass = glassDropdownItem(isLiquid, resolvedDark);

	const header = (
		<search className="block w-full">
			<form
				className="flex h-11 items-center gap-2 rounded-full bg-neutral-950/50 px-4 text-white shadow-[0_8px_30px_rgba(0,0,0,0.35)] ring-1 ring-white/20 backdrop-blur-md dark:bg-black/55"
				data-launchpad-search-form="true"
				onSubmit={(event) => {
					event.preventDefault();
					const first = displayRefs.find((ref) => ref.kind === "card");
					const card = first ? cardById.get(first.id) : undefined;
					if (!card) return;
					openLinkWithMode(
						linkOpenMode,
						card.url,
						openInNewTab,
						(href, target) => window.open(href, target),
					);
				}}
			>
				<Icon
					name="search"
					size={16}
					aria-hidden="true"
					className="shrink-0 text-white/70"
				/>
				<input
					type="text"
					value={query}
					onInput={(event) => setQuery(event.currentTarget.value)}
					placeholder="Search"
					aria-label="Search bookmarks"
					data-launchpad-search="true"
					className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-white/50"
				/>
				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<button
								type="button"
								aria-label="Launchpad options"
								title="Launchpad options"
								data-launchpad-options="true"
								className="inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
							>
								<Icon name="ellipsis" size={16} aria-hidden="true" />
							</button>
						}
					/>
					<DropdownMenuContent
						side="bottom"
						align="end"
						sideOffset={8}
						className={cn(glassMenu(isLiquid, resolvedDark), "min-w-60")}
					>
						<DropdownMenuItem
							className={menuItemClass}
							onClick={() => {
								closeLaunchpad();
								onOpenSettings("appearance");
							}}
						>
							<Icon name="settings" size={14} aria-hidden="true" />
							Open Settings
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuLabel className={menuLabelClass}>
								Sort by
							</DropdownMenuLabel>
							<DropdownMenuRadioGroup
								value={sort}
								onValueChange={(value) =>
									updateSettings({
										launchpadSort: value as typeof sort,
									})
								}
							>
								<DropdownMenuRadioItem value="manual" className={menuItemClass}>
									Manual order
								</DropdownMenuRadioItem>
								<DropdownMenuRadioItem value="name" className={menuItemClass}>
									Name (A–Z)
								</DropdownMenuRadioItem>
								<DropdownMenuRadioItem
									value="folders"
									className={menuItemClass}
								>
									Folders first
								</DropdownMenuRadioItem>
							</DropdownMenuRadioGroup>
						</DropdownMenuGroup>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuLabel className={menuLabelClass}>
								Display mode
							</DropdownMenuLabel>
							<DropdownMenuRadioGroup
								value={dialLayout}
								onValueChange={(value) =>
									updateSettings({ dialLayout: value as typeof dialLayout })
								}
							>
								<DropdownMenuRadioItem value="card" className={menuItemClass}>
									Cards
								</DropdownMenuRadioItem>
								<DropdownMenuRadioItem value="icon" className={menuItemClass}>
									Icons
								</DropdownMenuRadioItem>
							</DropdownMenuRadioGroup>
						</DropdownMenuGroup>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuLabel className={menuLabelClass}>
								Presentation
							</DropdownMenuLabel>
							<DropdownMenuRadioGroup
								value={presentation}
								onValueChange={(value) =>
									updateSettings({
										launchpadPresentation: value as typeof presentation,
									})
								}
							>
								<DropdownMenuRadioItem
									value="fullscreen"
									className={menuItemClass}
								>
									Full screen
								</DropdownMenuRadioItem>
								<DropdownMenuRadioItem value="window" className={menuItemClass}>
									Window
								</DropdownMenuRadioItem>
							</DropdownMenuRadioGroup>
						</DropdownMenuGroup>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuLabel className={menuLabelClass}>
								Browsing style
							</DropdownMenuLabel>
							<DropdownMenuRadioGroup
								value={browsingStyle}
								onValueChange={(value) =>
									updateSettings({
										launchpadBrowsingStyle: value as typeof browsingStyle,
									})
								}
							>
								<DropdownMenuRadioItem value="paged" className={menuItemClass}>
									Paged
								</DropdownMenuRadioItem>
								<DropdownMenuRadioItem value="scroll" className={menuItemClass}>
									Scroll
								</DropdownMenuRadioItem>
							</DropdownMenuRadioGroup>
						</DropdownMenuGroup>
					</DropdownMenuContent>
				</DropdownMenu>
			</form>
		</search>
	);

	if (presentation === "window") {
		return (
			<LaunchpadWindow
				roots={roots}
				activeRootId={activeRootId}
				onSelectRoot={(id) => {
					setContextFolderId(id);
					setQuery("");
				}}
				header={header}
				footer={dots}
			>
				<div className="flex h-full min-h-0 flex-col">{gridArea}</div>
			</LaunchpadWindow>
		);
	}

	return (
		<div
			className="flex h-full min-h-0 flex-col"
			data-launchpad-view="fullscreen"
		>
			<div className="flex shrink-0 justify-center px-4 pt-16 pb-1">
				<div className="w-full max-w-xl">{header}</div>
			</div>
			<div className="flex min-h-0 flex-1 flex-col">
				{isPaged ? gridArea : <div className="min-h-0 flex-1">{gridArea}</div>}
			</div>
			{dots ? (
				<div className="flex shrink-0 justify-center pt-1 pb-6">{dots}</div>
			) : null}
		</div>
	);
}
