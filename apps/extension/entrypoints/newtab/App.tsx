import { SidebarInset } from "@ktab/ui/components/sidebar";
import { DURATION, EASE, SPRING } from "@ktab/ui/lib/motion";
import { motion, useReducedMotion } from "motion/react";
import { Toaster } from "@ktab/ui/components/sonner";
import { belowBreakpointQuery } from "@ktab/ui/lib/breakpoints";
import {
	memo,
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { KtabGlassScene } from "@ktab/ui/product/glass-scene";
import {
	AppearanceProvider,
	useAppearance,
} from "../../src/components/newtab/appearance-provider";
import { ClockWidget } from "../../src/components/newtab/clock-widget";
import {
	DashboardErrorBoundary,
	DashboardSectionFallback,
} from "../../src/components/newtab/dashboard-error-boundary";
import { DialGrid } from "../../src/components/newtab/dial-grid";
import { EmptyFolderCta } from "../../src/components/newtab/empty-folder-cta";
import type { FolderPreviewItem } from "../../src/components/newtab/folders/folder-preview-card";
import { GoToTopButton } from "../../src/components/newtab/go-to-top";
import { HistoryDialog } from "../../src/components/newtab/history-dialog";
import { HistoryManager } from "../../src/components/newtab/history-manager";
import { PageContextMenu } from "../../src/components/newtab/page-context-menu";
import { QuickLinks } from "../../src/components/newtab/quick-links";
import { RefreshProgressToast } from "../../src/components/newtab/refresh-progress-toast";
import { RestMode } from "../../src/components/newtab/rest-mode";
import {
	bindSearchShortcut,
	isSearchStuck,
	searchAccess,
	searchStuckLockTopPx,
	searchStuckPresentation,
} from "../../src/components/newtab/search/search-access";
import {
	UnifiedSearch,
	type UnifiedSearchHandle,
} from "../../src/components/newtab/search/unified-search";
import { SelectionTray } from "../../src/components/newtab/selection-tray";
import type {
	SettingsPaneId,
	SettingsSidebarProps,
} from "../../src/components/newtab/settings";
import {
	SettingsMotionFrame,
	SettingsMotionSidebar,
	SettingsMotionWorkspace,
} from "../../src/components/newtab/settings/settings-motion-workspace";
import { NavigationToolbar } from "../../src/components/newtab/toolbar/navigation-toolbar";
import { ToolbarActions } from "../../src/components/newtab/toolbar/toolbar-actions";
import { WeatherToolbar } from "../../src/components/newtab/weather/weather-toolbar";
import { WeatherWidget } from "../../src/components/newtab/weather/weather-widget";
import { WidgetSection } from "../../src/components/newtab/widget-section";
import { GitHubWidget } from "../../src/components/newtab/widgets/github-widget";
import { MarketWidget } from "../../src/components/newtab/widgets/market-widget";
import { MusicWidget } from "../../src/components/newtab/widgets/music-widget";
import { MoveToDialog } from "../../src/components/shared/move-to-dialog";
import { useCrossTabSync } from "../../src/hooks/use-cross-tab-sync";
import { useFolderPager } from "../../src/hooks/use-folder-pager";
import { usePersistenceErrorToast } from "../../src/hooks/use-persistence-error-toast";
import { useTwoSectionCompactViewport } from "../../src/hooks/use-two-section-compact-viewport";
import {
	type BackNavSession,
	entryStateFor,
	isFreshTabNavigation,
	pushBackNavEntry,
	readBackNavSession,
	readCurrentBackNavEntry,
	recordFolderScroll,
	replaceBackNavEntry,
	resolveBootFolder,
	scrollTopForFolder,
	sessionFromEntryState,
	stepBackNavHistory,
	writeBackNavSession,
} from "../../src/lib/back-nav-session";
import { resolveFrozenDragGroup } from "../../src/lib/drag-group";
import { neighborRootId } from "../../src/lib/folder-swipe";
import {
	getBreadcrumb,
	getChildren,
	wouldCreateCycle,
} from "../../src/lib/folder-tree";
import type { HistorySummary } from "../../src/lib/history";
import {
	buildHistoryEntry,
	clearGestureCapture,
	type GestureCapture,
	snapshotSetup,
	takeGestureCapture,
} from "../../src/lib/history-capture";
import {
	isInteractiveTarget,
	isScrollGutterPress,
	SPEED_DIAL_INTERACTIVE_SELECTOR,
} from "../../src/lib/interaction-scope";
import {
	getOrderedRefs,
	type ItemOrder,
	type ItemRef,
	ROOT_CONTAINER,
} from "../../src/lib/item-order";
import type {
	NavigationHistory,
	NavigationState,
} from "../../src/lib/navigation";
import {
	createNavigationHistory,
	getNavigationState,
	pruneNavigationHistory,
	pushNavigation,
	traverseBack,
	traverseForward,
} from "../../src/lib/navigation";
import { requestMissingRefresh } from "../../src/lib/thumbnail-refresh-client";
import {
	clampMonotonePresented,
	clampPresented,
	classifyGestureOrigin,
	closeSectionGate,
	decideBoundaryFlight,
	decideGateCrossing,
	decideLeadCrossing,
	decideSnapRest,
	desktopSearchHandoffScrollTop,
	effectiveTwoSectionLayout,
	flightStageOffset,
	type GestureOrigin,
	gateScrollPin,
	gridSectionScrollTop,
	isFlickVelocity,
	isNativeMomentumVelocity,
	isSectionSpringSettled,
	landedGestureOrigin,
	landSectionGate,
	navbarEntranceVisible,
	nextWheelAccumulation,
	openSectionGate,
	releaseSectionGateContact,
	SECTION_DESKTOP_SEARCH_EXIT_PX,
	SECTION_GATE_DECAY_MS,
	SECTION_GATE_OPEN,
	SECTION_GRID_BOUNDARY_TOLERANCE_PX,
	SECTION_CORRIDOR_DEPTH_PX,
	SECTION_REVERSE_ZONE_PX,
	SECTION_WHEEL_INTENT_PX,
	SECTION_WHEEL_WINDOW_MS,
	sectionFlightTarget,
	sectionGridEntrance,
	sectionVisualState,
	type SectionSpringParams,
	stepSectionSpring,
	shouldOpenGateAfterDecay,
	shouldOpenGateForWheel,
	type SectionFlightDirection,
	type SectionFlightTarget,
	type SectionGestureGate,
	type WheelAccumulation,
	wheelDeltaPx,
} from "../../src/lib/two-section";
import { faviconUrl } from "../../src/lib/url";
import { cn } from "../../src/lib/utils";
import { useHistoryStore } from "../../src/stores/history-store";
import { setPagerDisplayRootId } from "../../src/stores/pager-display-store";
import { useImageStore } from "../../src/stores/image-store";
import { useRenameStore } from "../../src/stores/rename-store";
import {
	getSectionBoundaryState,
	setSectionBoundaryState,
	useSectionBoundary,
} from "../../src/stores/section-boundary-store";
import { useSelectionStore } from "../../src/stores/selection-store";
import {
	settingsMotionStore,
	useSettingsMotionStore,
} from "../../src/stores/settings-motion-store";
import {
	setupSeededFromMirror,
	useSetupStore,
} from "../../src/stores/setup-store";
import type {
	Card,
	DashboardWidgetId,
	Folder,
	WidgetPlacement,
} from "../../src/types";

import "@ktab/ui/product.css";

/**
 * Live compact-viewport flag (≤760px) for render-time branching that CSS
 * alone cannot do honestly — currently: suppressing the compact Search
 * button next to Settings on mobile, where the main bar itself sticks to
 * the top instead (see isSearchStuck).
 */
function subscribeCompactViewport(onChange: () => void): () => void {
	const query = window.matchMedia(belowBreakpointQuery("compact"));
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

function compactViewportSnapshot(): boolean {
	return window.matchMedia(belowBreakpointQuery("compact")).matches;
}

function useCompactViewport(): boolean {
	return useSyncExternalStore(
		subscribeCompactViewport,
		compactViewportSnapshot,
		() => false,
	);
}


/** Writes a data attribute only when its value actually changes. */
function setDomAttribute(
	element: Element,
	name: string,
	value: string | null,
): void {
	if (value === null) {
		if (element.hasAttribute(name)) element.removeAttribute(name);
		return;
	}
	if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

/**
 * The one moerat glass scene for the page (see KtabGlassScene): the lib
 * GlassScene provider mounts once with the page and follows the resolved
 * theme. In Flat the provider stays mounted (no subtree remount on Material
 * toggles) but roots its scene at a detached inert element and exposes no
 * scene to surfaces — calm CSS, zero live roots, zero canvases.
 */
function GlassSceneGate({ children }: { children: ReactNode }) {
	const { isLiquid, resolvedDark } = useAppearance();
	return (
		<KtabGlassScene
			enabled={isLiquid}
			resolvedDark={resolvedDark}
			className="relative flex h-full min-h-0 w-full flex-col"
		>
			{children}
		</KtabGlassScene>
	);
}

/**
 * Sonner toasts follow the app theme explicitly — `theme="system"` would
 * read the OS instead of the user's Light/Dark/Auto setting.
 */
function ThemedToaster() {
	const { resolvedDark } = useAppearance();
	return (
		<Toaster
			theme={resolvedDark ? "dark" : "light"}
			position="bottom-center"
			gap={8}
			// Always expanded: Sonner's collapsed stack recalculates every
			// toast's offset/scale on hover, which visibly shifts neighbours
			// (notably the refresh progress shell). Concurrent newtab toasts
			// are rare; fully-visible stacking is calmer and clearer.
			expand
		/>
	);
}

/** One root folder's grid data, for an offscreen pager neighbour slide. */
interface FolderViewData {
	folderId: string;
	cards: Card[];
	subfolders: Folder[];
	previewCards: Record<string, FolderPreviewItem[]>;
}

interface HomeSurfaceProps {
	restMode: boolean;
	/** Setup finished loading (or was mirror-seeded): empty state may show. */
	setupReady: boolean;
	/** Locked pager direction (media undefer for that neighbour). */
	pagerSide: "previous" | "next" | null;
	/** Idle-preloaded neighbours decode media at mount, never at lock. */
	pagerPreloaded: boolean;
	/** Constant navigation for neighbour slides (memo-stable at commit). */
	pagerStableNavigation: NavigationState;
	/** Folders whose media already decoded once (never re-defer). */
	mediaUndeferredIds: Set<string>;
	activeFolderId: string;
	cards: Card[];
	subfolders: Folder[];
	/** Pager track the finger drags (transform only); neighbours slide on it. */
	folderPagerTrackRef: RefObject<HTMLDivElement | null>;
	pagerPreviousView: FolderViewData | null;
	pagerNextView: FolderViewData | null;
	showPagerPrevious: boolean;
	showPagerNext: boolean;
	allCards: Card[];
	allFolders: Folder[];
	itemOrder: ItemOrder;
	cardCounts: Record<string, number>;
	previewCards: Record<string, FolderPreviewItem[]>;
	navigation: NavigationState;
	isEmpty: boolean;
	currentFolderName: string;
	historyOpen: boolean;
	pageIds: string[];
	speedDialScrollRef: RefObject<HTMLDivElement | null>;
	/** Grid section root — the two-section boundary + scroll target. */
	gridSectionRef: RefObject<HTMLDivElement | null>;
	/** Composed stage the section flight translates (hero + grid together). */
	stageRef: RefObject<HTMLDivElement | null>;
	/** Hero section: direct data-hero-dim writes during a flight. */
	heroSectionRef: RefObject<HTMLElement | null>;
	searchAnchorRef: RefObject<HTMLDivElement | null>;
	/** Two-section home on: hero/grid split (off renders the classic stack). */
	twoSectionLayout: boolean;
	unifiedSearchRef: RefObject<UnifiedSearchHandle | null>;
	onExitRestMode: () => void;
	onSelectFolder: (id: string) => void;
	onOpenSettings: (
		pane?: SettingsPaneId,
		action?: SettingsSidebarProps["initialAction"],
	) => void;
	onDelete: (id: string) => void;
	onDeleteFolder: (id: string) => void;
	onNewSubfolder: (parentId: string) => void;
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
	onReorderGroup: (
		container: string,
		groupIds: string[],
		target: ItemRef,
		position: "before" | "after",
	) => void;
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
	onSelectAll: () => void;
	onHistoryOpenChange: (open: boolean) => void;
}

/**
 * Home stays mounted and memoized while the Settings sibling animates. The
 * previous parent-level showSettings state invalidated this whole subtree on
 * every open/close frame, which made the grid and its motion measurements do
 * work even though none of its inputs changed.
 */
const HomeSurface = memo(function HomeSurface({
	restMode,
	setupReady,
	pagerSide,
	pagerPreloaded,
	pagerStableNavigation,
	mediaUndeferredIds,
	activeFolderId,
	cards,
	subfolders,
	folderPagerTrackRef,
	pagerPreviousView,
	pagerNextView,
	showPagerPrevious,
	showPagerNext,
	allCards,
	allFolders,
	itemOrder,
	cardCounts,
	previewCards,
	navigation,
	isEmpty,
	currentFolderName,
	historyOpen,
	pageIds,
	speedDialScrollRef,
	gridSectionRef,
	stageRef,
	heroSectionRef,
	twoSectionLayout,
	searchAnchorRef,
	unifiedSearchRef,
	onExitRestMode,
	onSelectFolder,
	onOpenSettings,
	onDelete,
	onDeleteFolder,
	onNewSubfolder,
	onMoveItems,
	onLiveReorder,
	onReorderGroup,
	onInsertCardsAt,
	onPreviewDrop,
	onCombineCards,
	canNestFolder,
	onSelectAll,
	onHistoryOpenChange,
}: HomeSurfaceProps) {
	const homeReduceMotion = useReducedMotion() ?? false;
	/** Compact two-section drops the grid entrance entirely (see below). */
	const homeCompactViewport = useCompactViewport();
	// Classic layout only: the two-section grid entrance is driven by the
	// frame's data-grid-engaged attribute and compositor CSS transitions.
	const gridEntrancePose = sectionGridEntrance({
		twoSectionLayout: false,
		compactViewport: homeCompactViewport,
		gridEngaged: true,
	});
	/** Dragging a widget into (or out of) the clock row writes its placement. */
	const handleWidgetPlacementChange = useCallback(
		(id: DashboardWidgetId, target: WidgetPlacement) => {
			const widgets = useSetupStore.getState().settings.widgets;
			useSetupStore.getState().updateSettings({
				widgets: {
					...widgets,
					placement: { ...widgets.placement, [id]: target },
				},
			});
		},
		[],
	);
	// The active grid and its pager neighbours render through one path, so
	// a neighbour slide is pixel-identical to the grid it becomes on commit.
	const renderGrid = (
		view: FolderViewData,
		emptyState?: ReactNode,
		mediaDeferred = false,
		slideNavigation?: NavigationState,
	) => (
		<DialGrid
			mediaDeferred={mediaDeferred}
			folderId={view.folderId}
			cards={view.cards}
			subfolders={view.subfolders}
			allCards={allCards}
			allFolders={allFolders}
			itemOrder={itemOrder}
			cardCounts={cardCounts}
			previewCards={view.previewCards}
			onDelete={onDelete}
			onDeleteFolder={onDeleteFolder}
			onOpenFolder={onSelectFolder}
			onNewSubfolder={onNewSubfolder}
			onMoveItems={onMoveItems}
			onLiveReorder={onLiveReorder}
			onReorderGroup={onReorderGroup}
			onInsertCardsAt={onInsertCardsAt}
			onPreviewDrop={onPreviewDrop}
			onCombineCards={onCombineCards}
			canNestFolder={canNestFolder}
			navigation={slideNavigation ?? navigation}
			emptyState={emptyState}
		/>
	);

	// Keyed pager window: slides are keyed by folder id so a swipe commit
	// ROTATES mounted instances (current → previous slot, neighbour →
	// current) instead of remounting grids on the commit task. Only the
	// new outer neighbour mounts, and the pager defers it off-commit.
	const currentView: FolderViewData = {
		folderId: activeFolderId,
		cards,
		subfolders,
		previewCards,
	};
	const pagerSlides: Array<{
		view: FolderViewData;
		slot: "previous" | "current" | "next";
	}> = [
		...(showPagerPrevious && pagerPreviousView
			? [{ view: pagerPreviousView, slot: "previous" as const }]
			: []),
		{ view: currentView, slot: "current" as const },
		...(showPagerNext && pagerNextView
			? [{ view: pagerNextView, slot: "next" as const }]
			: []),
	];

	// One element list feeds both widget zones; the placement filter decides
	// which instance actually mounts each widget. Memoized so the memoized
	// WidgetSection can skip HomeSurface rerenders (pager commits).
	const widgetSectionItems = useMemo(
		() => [
			{ id: "weather" as const, content: <WeatherWidget /> },
			{ id: "music" as const, content: <MusicWidget /> },
			{ id: "market" as const, content: <MarketWidget /> },
			{ id: "github" as const, content: <GitHubWidget /> },
		],
		[],
	);

	const gridRegionContent = (
		<DashboardErrorBoundary
			fallback={(retry) => (
				<DashboardSectionFallback
					label="Bookmarks"
					retry={retry}
					className="mx-auto w-full max-w-[1216px]"
				/>
			)}
		>
			{/* Folder pager stage: the current grid rides the track
	    the finger drags; neighbours sit offscreen at
	    ±100% (inert, unfocusable) until a swipe slides
	    them in. Only the grid pages — the hero, search
	    and quick links stay put, matching the page-motion
	    model every other navigation uses. */}
			<div
				// Stage top padding (product.css token) restores the
				// breathing room the grid's negative safe-padding
				// margin needs — without it the overflow-hidden
				// stage clips the first row's hover/focus ring —
				// and carries the navbar→first-row air in both
				// home modes from the same source.
				className="relative overflow-hidden"
				data-folder-pager-stage="true"
			>
				<div
					ref={folderPagerTrackRef}
					className="relative"
					data-folder-pager-track="true"
				>
					{pagerSlides.map(({ view, slot }) => (
						<div
							key={view.folderId}
							aria-hidden={slot !== "current"}
							inert={slot !== "current"}
							className={
								slot === "current"
									? "relative"
									: "pointer-events-none absolute top-0 h-full w-full overflow-hidden"
							}
							style={
								slot === "next"
									? { left: "100%" }
									: slot === "previous"
										? { right: "100%" }
										: undefined
							}
							data-folder-pager-neighbor={slot !== "current" ? slot : undefined}
						>
							{renderGrid(
								view,
								slot === "current" && isEmpty && setupReady ? (
									<EmptyFolderCta
										onAdd={() =>
											onOpenSettings("bookmarks", {
												type: "add-link",
											})
										}
									/>
								) : undefined,
								// Neighbour slides defer thumbnail
								// decode only until they are mounted
								// for real: idle-preloaded neighbours
								// decode at their idle mount, a cold
								// neighbour at the horizontal lock —
								// never as a fresh decode wave during
								// the drag itself. The current slide
								// never defers. Neighbours also get a
								// stable navigation object so the memo
								// skips them on the commit render.
								slot !== "current" &&
									!pagerPreloaded &&
									pagerSide !== slot &&
									!mediaUndeferredIds.has(view.folderId),
								slot === "current" ? undefined : pagerStableNavigation,
							)}
						</div>
					))}
				</div>
			</div>
		</DashboardErrorBoundary>
	);

	return (
		<>
			{restMode && <RestMode onExit={onExitRestMode} />}

			<div
				ref={speedDialScrollRef}
				// pan-y: the browser keeps vertical scrolling (and claims it via
				// pointercancel) while horizontal travel stays observable for
				// the folder swipe — see lib/folder-swipe.ts.
				className="scrollbar-hidden relative flex min-h-0 flex-1 touch-pan-y flex-col overflow-y-auto overflow-x-hidden"
				data-speed-dial-scroll="true"
				tabIndex={-1}
			>
				<div className={cn(restMode && "rest-mode-hidden")}>
					{/* Ambient content remains in the normal page flow. */}
					<div ref={stageRef} className="speed-dial-home-stack">
						{/* Frosted protection band behind the crowded mobile top chrome
						    (stuck search + glided badges). Lives INSIDE the stage so it
						    shares the stage's stacking context while the flight
						    transform promotes it — frame-level ::before would paint
						    above the transformed stage and fog the stuck bar. At rest
						    the stage is not a stacking context, so the band's z-index
						    still sits one step below the chrome it protects. */}
						<div aria-hidden="true" className="speed-dial-stuck-band" />
						{/* Hero section: clock/greeting, search, quick links and
						    shelf widgets. In two-section home it owns the first
						    viewport; off, this wrapper reproduces the stack
						    rhythm byte-for-byte (see product.css). */}
						{/* Hero push-back: while the grid section owns the screen
						    the hero dims a step. The dim rides the frozen
						    class state plus one CSS opacity transition on the
						    hero's content groups (product.css), never an
						    opacity on this section (a section-level opacity
						    creates a stacking context, which trapped the stuck
						    mobile search beneath the grid's tiles) and never
						    an animated inherited custom property: writing a
						    variable on this ancestor invalidated style for the
						    whole hero subtree every frame of the flight. The
						    search anchor stays out of the dim so its
						    search-layer z-index wins, as in classic. */}
						<section
							ref={heroSectionRef}
							data-home-section="hero"
							data-hero-dim="false"
							className={cn(
								"speed-dial-home-hero-section",
								twoSectionLayout && "speed-dial-two-section-hero",
							)}
						>
							<main className="speed-dial-hero hero">
								<div className="ktab-ambient-hero" data-ambient-hero="true">
									<ClockWidget />
								</div>
								<DashboardErrorBoundary
									fallback={(retry) => (
										<section
											aria-label="Widgets"
											className="speed-dial-widget-section"
										>
											<DashboardSectionFallback
												label="Widgets"
												retry={retry}
												className="h-[172px] w-[356px] max-w-full"
											/>
										</section>
									)}
								>
									{/* Widgets dragged beside the clock live in the hero row. */}
									<WidgetSection
										placement="clock"
										items={widgetSectionItems}
										onPlacementChange={handleWidgetPlacementChange}
										onOpenSettings={onOpenSettings}
									/>
								</DashboardErrorBoundary>
								<div ref={searchAnchorRef} className="speed-dial-search-anchor">
									<UnifiedSearch
										ref={unifiedSearchRef}
										onNavigateFolder={onSelectFolder}
									/>
								</div>
							</main>

							<QuickLinks />
							<DashboardErrorBoundary
								fallback={(retry) => (
									<section
										aria-label="Widgets"
										className="speed-dial-widget-section flex flex-wrap items-center justify-center gap-3.5"
									>
										<DashboardSectionFallback
											label="Widgets"
											retry={retry}
											className="h-[172px] w-[356px] max-w-full"
										/>
									</section>
								)}
							>
								<WidgetSection
									placement="shelf"
									items={widgetSectionItems}
									onPlacementChange={handleWidgetPlacementChange}
									onOpenSettings={onOpenSettings}
								/>
							</DashboardErrorBoundary>
						</section>

						{/* Grid section: classic keeps the motion entrance; two-section's
						    entrance pose is driven by frame data-grid-engaged + CSS so the
						    takeoff never commits React. */}
						{twoSectionLayout ? (
							<div
								ref={gridSectionRef}
								data-home-section="grid"
								className="speed-dial-grid-region speed-dial-two-section-grid"
							>
								{gridRegionContent}
							</div>
						) : (
							<motion.div
								ref={gridSectionRef}
								data-home-section="grid"
								className="speed-dial-grid-region"
								initial={false}
								animate={
									homeReduceMotion
										? {
												opacity: 1,
												transition: {
													duration: DURATION.feedback,
													ease: EASE.out,
												},
											}
										: {
												transform: gridEntrancePose.transform,
												opacity: gridEntrancePose.opacity,
												transition:
													gridEntrancePose.transition === "enter"
														? {
																transform: { ...SPRING.panel, delay: 0.028 },
																opacity: {
																	duration: 0.22,
																	ease: EASE.out,
																	delay: 0.028,
																},
															}
														: { duration: 0.16, ease: EASE.out },
											}
								}
							>
								{gridRegionContent}
							</motion.div>
						)}
					</div>

					<MoveToDialog onNavigate={onSelectFolder} />
					<SelectionTray
						onNavigateFolder={onSelectFolder}
						pageIds={pageIds}
						onSelectAll={onSelectAll}
					/>
					<HistoryManager />
					<HistoryDialog
						open={historyOpen}
						onOpenChange={onHistoryOpenChange}
					/>
				</div>
			</div>

			{!restMode && (
				<GoToTopButton
					scrollRef={speedDialScrollRef}
					folderId={activeFolderId}
				/>
			)}
		</>
	);
});

/**
 * Mirrored toolbar exit: inert lands only once the exit settle has passed
 * (~320ms — past the panel tween's visible travel), never mid-exit. Focus
 * inside the pills moves to the home search launcher, else the scroller —
 * never silently dropped to <body> by the late inert. Subscribes to the
 * boundary store so the post-landing sync never re-renders App.
 */
function ToolbarVisibilityGuard({
	enabled,
	compactViewport,
	toolbarRef,
	scrollerRef,
}: {
	enabled: boolean;
	compactViewport: boolean;
	toolbarRef: RefObject<HTMLDivElement | null>;
	scrollerRef: RefObject<HTMLDivElement | null>;
}) {
	const searchStuck = useSectionBoundary("searchStuck");
	const gridSectionActive = useSectionBoundary("gridSectionActive");
	const navbarVisible = navbarEntranceVisible({
		enabled,
		compactViewport,
		searchStuck,
		gridSectionActive,
		flightDirection: null,
	});
	useEffect(() => {
		const toolbar = toolbarRef.current;
		if (!toolbar) return;
		if (!enabled || navbarVisible) {
			toolbar.removeAttribute("inert");
			return;
		}
		const active = document.activeElement;
		if (active instanceof HTMLElement && toolbar.contains(active)) {
			const launcher = scrollerRef.current?.querySelector<HTMLElement>(
				".ktab-search-launcher",
			);
			if (launcher) launcher.focus({ preventScroll: true });
			else scrollerRef.current?.focus({ preventScroll: true });
		}
		const timer = setTimeout(() => {
			toolbar.setAttribute("inert", "");
		}, 320);
		return () => clearTimeout(timer);
	}, [navbarVisible, enabled, toolbarRef, scrollerRef]);
	return null;
}

const SettingsMotionToolbarActions = memo(
	function SettingsMotionToolbarActions({
		onSettings,
		onSearch,
		searchEnabled,
		quickAccessEnabled,
		searchBarSticks,
	}: {
		onSettings: () => void;
		onSearch: () => void;
		searchEnabled: boolean;
		quickAccessEnabled: boolean;
		/** The main bar itself sticks, so the compact Search segment stays out. */
		searchBarSticks: boolean;
	}) {
		const open = useSettingsMotionStore((state) => state.phase === "open");
		// Small subscription: the post-landing boundary sync re-renders only
		// this cluster + its morph segment, never the App tree.
		const compactSearch = useSectionBoundary("compactSearch");
		const controls = searchAccess(
			{ enabled: searchEnabled, quickAccessEnabled },
			compactSearch,
		);
		const showCompactSearch =
			controls.showToolbar && !searchBarSticks;
		return (
			<div
				className={open ? "invisible" : undefined}
				aria-hidden={open}
				inert={open}
			>
				<ToolbarActions
					onSettings={onSettings}
					onSearch={onSearch}
					compactSearch={showCompactSearch}
				/>
			</div>
		);
	},
);

/** One in-flight section spring (owned outside React, stepped per rAF). */
interface SectionFlightState {
	direction: SectionFlightDirection;
	target: number;
	/** Last presented offset (what the stage transform currently shows). */
	position: number;
	/** Monotone guard: presentation never paints backwards from here. */
	floor: number;
	/** Spring velocity (px/s, + = toward larger scrollTop). */
	velocity: number;
	/** Previous rAF timestamp (ms) feeding the clamped step. */
	lastTime: number;
	/** Scheduled rAF id, or null when stopped/landed. */
	raf: number | null;
	params: SectionSpringParams;
	stopped: boolean;
}

export default function App() {
	useCrossTabSync();
	usePersistenceErrorToast();

	const folders = useSetupStore((s) => s.folders);
	const activeFolderId = useSetupStore((s) => s.activeFolderId);
	const setActiveFolder = useSetupStore((s) => s.setActiveFolder);
	const addFolder = useSetupStore((s) => s.addFolder);
	const deleteCard = useSetupStore((s) => s.deleteCard);
	const deleteFolder = useSetupStore((s) => s.deleteFolder);
	const insertCardAt = useSetupStore((s) => s.insertCardAt);
	const insertCardsAt = useSetupStore((s) => s.insertCardsAt);
	const moveFolders = useSetupStore((s) => s.moveFolders);
	const moveItemsToContainer = useSetupStore((s) => s.moveItemsToContainer);
	const reorderGroup = useSetupStore((s) => s.reorderGroup);
	const reorderItems = useSetupStore((s) => s.reorderItems);
	const reorderFolders = useSetupStore((s) => s.reorderFolders);
	const previewReorderItems = useSetupStore((s) => s.previewReorderItems);
	const createSubfolderFromCards = useSetupStore(
		(s) => s.createSubfolderFromCards,
	);
	const itemOrder = useSetupStore((s) => s.itemOrder ?? {});
	const searchEnabled = useSetupStore((s) => s.settings.search.enabled);
	const searchQuickAccessEnabled = useSetupStore(
		(s) => s.settings.search.quickAccessEnabled,
	);
	const appearanceMode = useSetupStore((s) => s.settings.appearanceMode);
	const twoSectionLayoutSetting = useSetupStore(
		(s) => s.settings.twoSectionLayout,
	);

	const beginRename = useRenameStore((s) => s.begin);
	const cancelRename = useRenameStore((s) => s.cancel);
	const [navigation, setNavigation] = useState<NavigationState>({
		direction: "forward",
		kind: "root",
	});
	const [navigationHistory, setNavigationHistory] = useState<NavigationHistory>(
		createNavigationHistory,
	);
	const navigationHistoryRef = useRef<NavigationHistory>(
		createNavigationHistory(),
	);
	const navigationReadyRef = useRef(false);
	const navigationLocationRef = useRef<string | null>(null);
	// Browser-Back tie (lib/back-nav-session): owned history entries above
	// the root entry, the deepest owned depth reached (forward entries live
	// below it), and the scroll each folder was left at. The scroll/flight
	// helpers are defined far below; these refs are assigned after them so
	// the navigation callbacks above can stay ordering-free.
	const folderScrollRef = useRef<Record<string, number>>({});
	const backNavDepthRef = useRef(0);
	const backNavMaxDepthRef = useRef(0);
	const backNavForwardRef = useRef(false);
	const pendingScrollRestoreRef = useRef<{
		folderId: string;
		scrollTop: number;
	} | null>(null);
	const readFolderScrollRef = useRef<() => number>(() => 0);
	const writeFolderScrollRef = useRef<(value: number) => void>(() => undefined);
	const cancelFlightRef = useRef<() => void>(() => undefined);

	const commitNavigationHistory = useCallback((next: NavigationHistory) => {
		navigationHistoryRef.current = next;
		setNavigationHistory(next);
	}, []);

	const snapshotBackNavSession = useCallback((): BackNavSession => {
		return {
			folderId: useSetupStore.getState().activeFolderId,
			history: navigationHistoryRef.current,
			scrollByFolder: folderScrollRef.current,
		};
	}, []);

	const saveBackNavSession = useCallback(
		(session?: BackNavSession) => {
			writeBackNavSession(session ?? snapshotBackNavSession());
		},
		[snapshotBackNavSession],
	);

	/** Remember where the current folder is scrolled before leaving it. */
	const recordCurrentFolderScroll = useCallback(() => {
		const folderId = useSetupStore.getState().activeFolderId;
		folderScrollRef.current = recordFolderScroll(
			snapshotBackNavSession(),
			folderId,
			readFolderScrollRef.current(),
		).scrollByFolder;
	}, [snapshotBackNavSession]);

	/** Queue the scroll a Back arrival restores; a manual arrival clears it. */
	const queueScrollRestore = useCallback((folderId: string) => {
		pendingScrollRestoreRef.current = {
			folderId,
			scrollTop: scrollTopForFolder(
				{
					folderId,
					history: navigationHistoryRef.current,
					scrollByFolder: folderScrollRef.current,
				},
				folderId,
			),
		};
	}, []);

	const applyPendingScrollRestore = useCallback(() => {
		const pending = pendingScrollRestoreRef.current;
		if (!pending) return;
		if (useSetupStore.getState().activeFolderId !== pending.folderId) return;
		pendingScrollRestoreRef.current = null;
		cancelFlightRef.current();
		writeFolderScrollRef.current(pending.scrollTop);
	}, []);

	// Persisted activeFolderId is the starting location only. Hydration marks
	// the session boundary so restoring it never creates a Back entry.
	// P3 hygiene: once hydrated, sweep thumbnail bytes nothing references
	// (reset/import/crash orphans) — best-effort, once per session.
	const sweepOrphans = useCallback(() => {
		const setup = useSetupStore.getState();
		void useImageStore.getState().sweepOrphanThumbnails(
			setup.cards.map((c) => c.thumbId),
			[
				...useHistoryStore.getState().past.flatMap((e) => e.thumbnails ?? []),
				...useHistoryStore.getState().future.flatMap((e) => e.thumbnails ?? []),
			],
		);
	}, []);

	useEffect(() => {
		const initializeNavigation = () => {
			const state = useSetupStore.getState();
			const validFolderIds = new Set(state.folders.map((folder) => folder.id));
			// Per-tab session (lib/back-nav-session): present only when this
			// tab already ran the extension, so a return/reload restores the
			// folder and scroll it left, while a brand-new tab starts at the
			// first root folder. Boot itself is never a Back entry.
			const storedSession = readBackNavSession();
			const session =
				storedSession && validFolderIds.has(storedSession.folderId)
					? storedSession
					: null;
			const boot = resolveBootFolder({
				sessionFolderId: session?.folderId ?? null,
				persistedFolderId: state.activeFolderId,
				firstRootFolderId: getChildren(state.folders, null)[0]?.id ?? "",
				freshTab: isFreshTabNavigation(),
			});
			folderScrollRef.current = session?.scrollByFolder ?? {};
			if (session) {
				const historyValidIds = new Set(validFolderIds);
				historyValidIds.delete(boot.folderId);
				commitNavigationHistory(
					pruneNavigationHistory(session.history, historyValidIds),
				);
				const bootScrollTop = scrollTopForFolder(session, boot.folderId);
				if (bootScrollTop > 0) {
					pendingScrollRestoreRef.current = {
						folderId: boot.folderId,
						scrollTop: bootScrollTop,
					};
				}
			}
			navigationLocationRef.current = boot.folderId;
			navigationReadyRef.current = true;
			if (boot.folderId !== state.activeFolderId) {
				setActiveFolder(boot.folderId);
			}
			// Adopt the entry this document loaded on when it is already ours
			// (a return deep in the stack); otherwise stamp it as the root
			// entry the first Back press will leave from.
			const currentEntry = readCurrentBackNavEntry();
			if (currentEntry && boot.source === "session") {
				backNavDepthRef.current = currentEntry.ktabDepth;
				backNavMaxDepthRef.current = currentEntry.ktabDepth;
			} else if (
				replaceBackNavEntry(
					entryStateFor(
						{
							folderId: boot.folderId,
							history: navigationHistoryRef.current,
							scrollByFolder: folderScrollRef.current,
						},
						0,
					),
				)
			) {
				backNavDepthRef.current = 0;
				backNavMaxDepthRef.current = 0;
			}
			backNavForwardRef.current = false;
			saveBackNavSession({
				folderId: boot.folderId,
				history: navigationHistoryRef.current,
				scrollByFolder: folderScrollRef.current,
			});
			// Same-folder boots never refire the active-folder effect, so the
			// restored scroll lands here once layout has settled.
			if (pendingScrollRestoreRef.current) {
				requestAnimationFrame(() => {
					requestAnimationFrame(applyPendingScrollRestore);
				});
			}
		};

		if (useSetupStore.persist.hasHydrated()) {
			initializeNavigation();
			sweepOrphans();
			return;
		}

		return useSetupStore.persist.onFinishHydration(() => {
			initializeNavigation();
			sweepOrphans();
		});
		// Every dependency is a stable callback or the store's stable
		// setter, so listing them keeps this a mount-only initialization.
	}, [
		applyPendingScrollRestore,
		commitNavigationHistory,
		saveBackNavSession,
		setActiveFolder,
		sweepOrphans,
	]);

	// Navigation always settles any stray rename session first (an input
	// unmounted by navigation never blurs, so without this a stale session
	// could linger and pop open unexpectedly later).
	const handleSelectFolder = useCallback(
		(id: string, opts?: { instant?: boolean }) => {
			const state = useSetupStore.getState();
			cancelRename();
			if (
				state.activeFolderId === id ||
				!state.folders.some((folder) => folder.id === id)
			)
				return;

			if (!navigationReadyRef.current) {
				navigationLocationRef.current = id;
				setActiveFolder(id);
				return;
			}

			const nextHistory = pushNavigation(
				navigationHistoryRef.current,
				state.activeFolderId,
				id,
			);
			commitNavigationHistory(nextHistory);
			// Own one browser entry for this visit, so browser Back walks the
			// same stack the in-app buttons walk. The store still shows the
			// outgoing folder here, which is whose scroll gets recorded.
			recordCurrentFolderScroll();
			pendingScrollRestoreRef.current = null;
			const steppedSession: BackNavSession = {
				folderId: id,
				history: nextHistory,
				scrollByFolder: folderScrollRef.current,
			};
			if (
				pushBackNavEntry(
					entryStateFor(steppedSession, backNavDepthRef.current + 1),
				)
			) {
				backNavDepthRef.current += 1;
				backNavMaxDepthRef.current = backNavDepthRef.current;
			}
			backNavForwardRef.current = false;
			saveBackNavSession(steppedSession);
			setNavigation({
				...getNavigationState(state.folders, state.activeFolderId, id),
				// Pager commits already slid the pages under the finger; the
				// grid swap itself must not replay page motion (see
				// page-motion's instant mode).
				instant: opts?.instant === true,
			});
			navigationLocationRef.current = id;
			setActiveFolder(id);
		},
		[
			cancelRename,
			commitNavigationHistory,
			recordCurrentFolderScroll,
			saveBackNavSession,
			setActiveFolder,
		],
	);

	const canNestFolder = useCallback(
		(folderId: string, targetFolderId: string) =>
			folderId !== targetFolderId &&
			!wouldCreateCycle(folders, folderId, targetFolderId),
		[folders],
	);

	const allCards = useSetupStore((s) => s.cards as Card[]);
	// Icon mode shows favicons, never captured previews, so the missing-preview
	// entry does not exist there: the count (and the menu item it gates) is
	// computed only in card mode — this is the single dialLayout check.
	const missingPreviewCount = useSetupStore((s) =>
		s.settings.dialLayout === "card"
			? s.cards.filter((c) => !c.thumbId).length
			: 0,
	);
	// Keep ten ordered cards available for Icon mode's stable 3×3 preview: the
	// ninth slot is the folder trigger and the tenth sits visibly underneath it.
	// Card mode still renders only its original four-card mosaic.
	const buildPreviewMap = useCallback(
		(containers: Folder[]) => {
			const map: Record<string, FolderPreviewItem[]> = {};
			const cardsById = new Map(allCards.map((card) => [card.id, card]));
			for (const folder of containers) {
				map[folder.id] = getOrderedRefs(folder.id, folders, allCards, itemOrder)
					.filter((ref) => ref.kind === "card")
					.map((ref) => cardsById.get(ref.id))
					.filter((card): card is Card => card !== undefined)
					.slice(0, 10)
					.map((c) => ({
						id: c.id,
						url: c.url,
						thumbId: c.thumbId,
						favicon: c.favicon || faviconUrl(c.url),
					}));
			}
			return map;
		},
		[allCards, folders, itemOrder],
	);

	// Full grid data per folder, cached by identity: the active view and
	// the pager neighbours share the SAME object, so a swipe commit rotates
	// the already-rendered neighbour into the current slide with identical
	// props (memoized DialGrid skips it instead of re-rendering 40 cards).
	const folderViewCache = useMemo(
		() => new Map<string, FolderViewData>(),
		[allCards, folders, itemOrder],
	);
	const folderViewData = useCallback(
		(folderId: string): FolderViewData => {
			const hit = folderViewCache.get(folderId);
			if (hit) return hit;
			const viewSubfolders = getChildren(folders, folderId);
			const view: FolderViewData = {
				folderId,
				cards: allCards
					.filter((c) => c.folderId === folderId)
					.sort((a, b) => a.order - b.order),
				subfolders: viewSubfolders,
				previewCards: buildPreviewMap(viewSubfolders),
			};
			folderViewCache.set(folderId, view);
			return view;
		},
		[folderViewCache, allCards, folders, buildPreviewMap],
	);
	const activeView = useMemo(
		() => folderViewData(activeFolderId),
		[folderViewData, activeFolderId],
	);
	const cards = activeView.cards;
	const subfolders = activeView.subfolders;
	const orderedRefs = useMemo(
		() => getOrderedRefs(activeFolderId, subfolders, cards, itemOrder),
		[activeFolderId, subfolders, cards, itemOrder],
	);
	const selectableItems = useMemo(
		() =>
			orderedRefs.map((ref) => ({
				id: ref.id,
				kind: ref.kind,
				sourceId: activeFolderId,
			})),
		[orderedRefs, activeFolderId],
	);
	const handleSelectAll = useCallback(() => {
		if (selectableItems.length === 0) return;
		// Union, not replace: items selected on other pages stay selected.
		useSelectionStore.getState().addAll(selectableItems);
	}, [selectableItems]);
	// Stable id list of the current page scope for the tray's contextual
	// Select all (local scope membership, never global).
	const pageIds = useMemo(
		() => selectableItems.map((item) => item.id),
		[selectableItems],
	);
	const breadcrumb = useMemo(
		() => getBreadcrumb(folders, activeFolderId),
		[folders, activeFolderId],
	);
	const activeRootId = breadcrumb[0]?.id ?? activeFolderId;
	const rootFolders = useMemo(() => getChildren(folders, null), [folders]);

	const handleBack = useCallback(() => {
		if (!navigationReadyRef.current) return;
		// Browser-backed Back: stepping the browser stack lets the popstate
		// handler commit, so this button and the browser gesture are one
		// movement. The internal walk below is only the fallback for when
		// the browser never accepted our entries.
		if (backNavDepthRef.current > 0) {
			recordCurrentFolderScroll();
			if (stepBackNavHistory("back")) return;
		}
		const state = useSetupStore.getState();
		const validFolderIds = new Set(state.folders.map((folder) => folder.id));
		const traversal = traverseBack(
			navigationHistoryRef.current,
			state.activeFolderId,
			validFolderIds,
		);
		commitNavigationHistory(traversal.history);
		if (!traversal.targetId) return;

		recordCurrentFolderScroll();
		cancelRename();
		setNavigation(
			getNavigationState(
				state.folders,
				state.activeFolderId,
				traversal.targetId,
				"back",
			),
		);
		navigationLocationRef.current = traversal.targetId;
		setActiveFolder(traversal.targetId);
		queueScrollRestore(traversal.targetId);
		saveBackNavSession();
	}, [
		cancelRename,
		commitNavigationHistory,
		queueScrollRestore,
		recordCurrentFolderScroll,
		saveBackNavSession,
		setActiveFolder,
	]);

	const handleForward = useCallback(() => {
		if (!navigationReadyRef.current) return;
		if (backNavForwardRef.current) {
			recordCurrentFolderScroll();
			if (stepBackNavHistory("forward")) return;
		}
		const state = useSetupStore.getState();
		const validFolderIds = new Set(state.folders.map((folder) => folder.id));
		const traversal = traverseForward(
			navigationHistoryRef.current,
			state.activeFolderId,
			validFolderIds,
		);
		commitNavigationHistory(traversal.history);
		if (!traversal.targetId) return;

		recordCurrentFolderScroll();
		cancelRename();
		setNavigation(
			getNavigationState(
				state.folders,
				state.activeFolderId,
				traversal.targetId,
				"forward",
			),
		);
		navigationLocationRef.current = traversal.targetId;
		setActiveFolder(traversal.targetId);
		queueScrollRestore(traversal.targetId);
		saveBackNavSession();
	}, [
		cancelRename,
		commitNavigationHistory,
		queueScrollRestore,
		recordCurrentFolderScroll,
		saveBackNavSession,
		setActiveFolder,
	]);

	// Folder deletion, reset, and cross-tab repair can change the store's
	// location without being navigation. Reconcile those changes without
	// recording them, and prune deleted IDs from both session branches.
	// M18: external location changes PRUNE the branches instead of resetting
	// them — a valid Back stack survived this repair before; it was being
	// wiped on every external repair. The (repaired) current location is
	// dropped from both branches so Back/Forward never land on it, but every
	// other valid entry is preserved.
	useEffect(() => {
		if (!navigationReadyRef.current) return;
		const validFolderIds = new Set(folders.map((folder) => folder.id));
		if (
			navigationLocationRef.current !== null &&
			navigationLocationRef.current !== activeFolderId
		) {
			// Store-side repairs (for example deleting the active subtree or
			// a cross-tab location change) are not a user traversal.
			navigationLocationRef.current = activeFolderId;
		}
		validFolderIds.delete(activeFolderId);
		commitNavigationHistory(
			pruneNavigationHistory(navigationHistoryRef.current, validFolderIds),
		);
	}, [activeFolderId, commitNavigationHistory, folders]);

	// The browser's Back/Forward walks the entries handleSelectFolder owns.
	// An entry state that is not ours belongs to another owner (the compact
	// Settings sheet pushes its own above ours and unwinds them on close),
	// so it is ignored here and handled there. Landing back on our own
	// entry after such an unwind only moves the depth bookkeeping.
	useEffect(() => {
		const onPopState = () => {
			if (!navigationReadyRef.current) return;
			const entry = readCurrentBackNavEntry();
			if (!entry) return;
			const state = useSetupStore.getState();
			const validFolderIds = new Set(state.folders.map((folder) => folder.id));
			const previousDepth = backNavDepthRef.current;
			backNavDepthRef.current = entry.ktabDepth;
			backNavMaxDepthRef.current = Math.max(
				backNavMaxDepthRef.current,
				entry.ktabDepth,
			);
			backNavForwardRef.current = entry.ktabDepth < backNavMaxDepthRef.current;
			if (
				entry.folderId === state.activeFolderId ||
				!validFolderIds.has(entry.folderId)
			) {
				return;
			}
			recordCurrentFolderScroll();
			cancelRename();
			const historyValidIds = new Set(validFolderIds);
			historyValidIds.delete(entry.folderId);
			commitNavigationHistory(
				pruneNavigationHistory(
					sessionFromEntryState(entry, folderScrollRef.current).history,
					historyValidIds,
				),
			);
			setNavigation(
				getNavigationState(
					state.folders,
					state.activeFolderId,
					entry.folderId,
					entry.ktabDepth > previousDepth ? "forward" : "back",
				),
			);
			navigationLocationRef.current = entry.folderId;
			setActiveFolder(entry.folderId);
			queueScrollRestore(entry.folderId);
			saveBackNavSession();
		};
		window.addEventListener("popstate", onPopState);
		return () => window.removeEventListener("popstate", onPopState);
	}, [
		cancelRename,
		commitNavigationHistory,
		queueScrollRestore,
		recordCurrentFolderScroll,
		saveBackNavSession,
		setActiveFolder,
	]);

	// Leaving for an external site (same-tab navigation, a backgrounded tab,
	// or bfcache freeze) snapshots the session so the return — bfcache,
	// reload, or discarded-tab remount — restores folder and scroll.
	useEffect(() => {
		const save = () => {
			recordCurrentFolderScroll();
			saveBackNavSession();
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === "hidden") save();
		};
		window.addEventListener("pagehide", save);
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			window.removeEventListener("pagehide", save);
			document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [recordCurrentFolderScroll, saveBackNavSession]);

	// A Back arrival restores the scroll its folder was left at. The restore
	// cancels any section flight first, so a two-section toolbar flight to
	// the grid top never fights the position being restored.
	useEffect(() => {
		if (pendingScrollRestoreRef.current?.folderId === activeFolderId) {
			applyPendingScrollRestore();
		}
	}, [activeFolderId, applyPendingScrollRestore]);

	// Item count per folder (cards only).
	const cardCounts = useMemo(() => {
		const counts: Record<string, number> = {};
		for (const c of allCards) {
			counts[c.folderId] = (counts[c.folderId] ?? 0) + 1;
		}
		return counts;
	}, [allCards]);

	const previewCards = activeView.previewCards;
	const orderedRootIds = useMemo(
		() =>
			[...rootFolders]
				.sort((a, b) => a.order - b.order)
				.map((folder) => folder.id),
		[rootFolders],
	);
	const pagerPreviousId = neighborRootId(
		orderedRootIds,
		activeRootId,
		"previous",
	);
	const pagerNextId = neighborRootId(orderedRootIds, activeRootId, "next");
	const pagerPreviousView = useMemo(
		() => (pagerPreviousId ? folderViewData(pagerPreviousId) : null),
		[pagerPreviousId, folderViewData],
	);
	const pagerNextView = useMemo(
		() => (pagerNextId ? folderViewData(pagerNextId) : null),
		[pagerNextId, folderViewData],
	);

	// Whether the current folder is empty (no cards and no subfolders).
	const isEmpty = cards.length === 0 && subfolders.length === 0;

	// Current folder name for the empty landing badge.
	const currentFolderName = useMemo(() => {
		const folder = folders.find((f) => f.id === activeFolderId);
		return folder?.name ?? "Home";
	}, [folders, activeFolderId]);

	// UI state.
	const [historyOpen, setHistoryOpen] = useState(false);
	// Empty-state gate: until the setup is ready (hydrated, or seeded from
	// the mirror with real data) the grid must never claim the folder is
	// empty — that was the deterministic "Add a link instead of bookmarks"
	// first load on profiles without a usable mirror.
	const [setupHydrated, setSetupHydrated] = useState(() =>
		useSetupStore.persist.hasHydrated(),
	);
	useEffect(
		() => useSetupStore.persist.onFinishHydration(() => setSetupHydrated(true)),
		[],
	);
	const setupReady = setupHydrated || setupSeededFromMirror;
	const unifiedSearchRef = useRef<UnifiedSearchHandle>(null);
	const [restMode, setRestMode] = useState(false);
	// New tabs are opened many times a day: no entrance animation. The wake
	// class is reserved for the one deliberate transition (Rest Mode exit).
	const [wakeActive, setWakeActive] = useState(false);
	// Search/scroll boundary logic lives in refs during a flight; React
	// components subscribe to the small boundary store synced after landing.
	// Session-only by design (Q4): every new tab starts on the hero, and
	// nothing here is persisted.
	const gridSectionActiveRef = useRef(false);
	const compactSearchRef = useRef(false);
	const searchStuckRef = useRef(false);
	/** Live flight direction, managed directly on the DOM during the flight. */
	const flightDirectionRef = useRef<SectionFlightDirection | null>(null);
	const compactViewport = useCompactViewport();
	const twoSectionCompactViewport = useTwoSectionCompactViewport();
	// Effective mode: always two-section on phone/tablet viewports,
	// saved preference elsewhere (never overwritten — see
	// effectiveTwoSectionLayout).
	const twoSectionLayout = effectiveTwoSectionLayout({
		setting: twoSectionLayoutSetting,
		compactViewport: twoSectionCompactViewport,
	});
	const twoSectionCompact = twoSectionLayout && twoSectionCompactViewport;
	const stuckPresentation = searchStuckPresentation({
		twoSectionLayout,
		compactViewport,
		twoSectionCompact,
	});
	const shortcutEnabled = searchAccess(
		{ enabled: searchEnabled, quickAccessEnabled: searchQuickAccessEnabled },
		false,
	).shortcutEnabled;

	const triggerWake = useCallback(() => {
		setWakeActive(true);
		window.setTimeout(() => setWakeActive(false), 520);
	}, []);

	const handleCloseSettings = useCallback(() => {
		// Keep the layout footprint until the mounted panel's transform reaches
		// its closed position. The shell store lets only motion subscribers
		// rerender; Home's data selectors stay untouched.
		settingsMotionStore.getState().close();
	}, []);

	// Open Settings window with optional pane & action deep-linking
	const handleOpenSettings = useCallback(
		(pane?: SettingsPaneId, action?: SettingsSidebarProps["initialAction"]) => {
			// The panel stays mounted, so one synchronous store update drives its
			// transform and the aligned Home frame together. There is no rAF gap
			// for the layout to settle in a separate commit.
			settingsMotionStore.getState().open(pane, action);
		},
		[],
	);

	const handleToggleSettings = useCallback(() => {
		if (settingsMotionStore.getState().phase === "open") {
			handleCloseSettings();
			return;
		}
		handleOpenSettings();
	}, [handleCloseSettings, handleOpenSettings]);

	const enterRestMode = useCallback(() => {
		handleCloseSettings();
		setRestMode(true);
	}, [handleCloseSettings]);

	const exitRestMode = useCallback(() => {
		setRestMode(false);
		triggerWake();
	}, [triggerWake]);

	useEffect(() => {
		if (!restMode) return;
		function handleRestModeKey(event: KeyboardEvent) {
			if (
				event.key !== "Escape" &&
				event.key !== "Enter" &&
				event.key !== " "
			) {
				return;
			}
			event.preventDefault();
			exitRestMode();
		}
		document.addEventListener("keydown", handleRestModeKey);
		return () => document.removeEventListener("keydown", handleRestModeKey);
	}, [restMode, exitRestMode]);

	const handleSpeedDialBackgroundPointer = useCallback(
		(event: PointerEvent) => {
			if (
				settingsMotionStore.getState().phase !== "open" ||
				event.pointerType !== "mouse"
			)
				return;
			if (event.button !== 0 && event.button !== 2) return;

			const target = event.target;
			if (!(target instanceof Element)) return;
			if (target.closest(SPEED_DIAL_INTERACTIVE_SELECTOR)) return;

			// This handler is scoped to the real Speed Dial scroll surface. A
			// background click closes the sidebar, while the subsequent native
			// contextmenu event is intentionally left untouched for right-clicks.
			handleCloseSettings();
		},
		[handleCloseSettings],
	);

	// The toolbar is an alternate trigger for the one mounted Search controller.
	// Focus it in place: the compact affordance must not move native scrolling
	// or create a second Search state/controller.
	const handleOpenSearch = useCallback(() => {
		unifiedSearchRef.current?.focus();
	}, []);
	const handleToggleSearch = useCallback(() => {
		unifiedSearchRef.current?.toggle();
	}, []);

	// Drop one bookmark onto another: fold both into a fresh subfolder and
	// immediately offer it for naming. Atomic — nothing is lost on failure —
	// and reversible: the created folder plus both cards form one entry.
	const handleCombineCards = useCallback(
		(draggedCardId: string, targetCardId: string) => {
			const capture = takeGestureCapture();
			const id = createSubfolderFromCards(
				activeFolderId,
				draggedCardId,
				targetCardId,
				"New Folder",
			);
			if (!id) {
				clearGestureCapture();
				return;
			}
			if (capture) {
				const live = useSetupStore.getState();
				const entry = buildHistoryEntry(
					capture,
					live.cards,
					live.folders,
					live.itemOrder,
					{ kind: "combine", total: 2, cardCount: 2, folderCount: 0 },
				);
				if (entry) useHistoryStore.getState().commit(entry);
			}
			useSelectionStore.getState().clear();
			beginRename({ kind: "folder", id });
		},
		[createSubfolderFromCards, activeFolderId, beginRename],
	);

	const handleLiveReorder = useCallback(
		(
			container: string,
			dragged: ItemRef,
			target: ItemRef,
			position: "before" | "after",
		) => {
			reorderItems(container, dragged, target, position);
		},
		[reorderItems],
	);

	const handleMoveItems = useCallback(
		(cardIds: string[], folderIds: string[], targetFolderId: string) => {
			moveItemsToContainer(targetFolderId, cardIds, folderIds);
		},
		[moveItemsToContainer],
	);

	const handleReorderGroup = useCallback(
		(
			container: string,
			groupIds: string[],
			target: ItemRef,
			position: "before" | "after",
		) => {
			reorderGroup(container, groupIds, target, position);
		},
		[reorderGroup],
	);

	const handleInsertCardsAt = useCallback(
		(
			targetFolderId: string,
			cardIds: string[],
			targetCardId: string,
			position: "before" | "after",
		) => {
			insertCardsAt(targetFolderId, cardIds, targetCardId, position);
		},
		[insertCardsAt],
	);

	const handlePreviewDrop = useCallback(
		(
			targetFolderId: string,
			draggedCardId: string,
			targetCardId: string,
			position: "before" | "after",
		) => {
			insertCardAt(targetFolderId, draggedCardId, targetCardId, position);
		},
		[insertCardAt],
	);

	// Tabbar/overflow drop: the move persists first (multi-aware, both kinds
	// in one store call so a mixed group can never be half-moved), then any
	// spring-loaded navigation is just a view change. A committed drop ends
	// the gesture: the selection closes so the tray never reopens over items
	// the user just finished moving. The gesture diff commits one history
	// entry announced with Undo.
	const handleTabDrop = useCallback(
		(draggedId: string, targetId: string) => {
			const state = useSetupStore.getState();
			const selection = useSelectionStore.getState().items;
			// L8: the frozen group survives a mid-drag selection clear.
			const group = resolveFrozenDragGroup(
				{ kind: "card", id: draggedId },
				selection,
				state.cards,
				state.folders,
				state.itemOrder,
			);
			const cardIds = group
				.filter(
					(member) =>
						member.kind === "card" &&
						state.cards.find((c) => c.id === member.id)?.folderId !== targetId,
				)
				.map((member) => member.id);
			const folderIds = group
				.filter(
					(member) =>
						member.kind === "folder" &&
						member.id !== targetId &&
						!wouldCreateCycle(state.folders, member.id, targetId),
				)
				.map((member) => member.id);
			if (cardIds.length === 0 && folderIds.length === 0) {
				clearGestureCapture();
				return;
			}
			const capture = takeGestureCapture();
			moveItemsToContainer(targetId, cardIds, folderIds);
			if (capture) {
				const total = cardIds.length + folderIds.length;
				const live = useSetupStore.getState();
				const dest = live.folders.find((f) => f.id === targetId)?.name;
				const entry = buildHistoryEntry(
					capture,
					live.cards,
					live.folders,
					live.itemOrder,
					{
						kind: "move",
						total,
						cardCount: cardIds.length,
						folderCount: folderIds.length,
						dest,
						label:
							total === 1
								? cardIds.length === 1
									? live.cards
											.find((c) => c.id === cardIds[0])
											?.title?.trim() || undefined
									: live.folders.find((f) => f.id === folderIds[0])?.name
								: undefined,
					},
				);
				if (entry) useHistoryStore.getState().commit(entry);
			}
			useSelectionStore.getState().clear();
		},
		[moveItemsToContainer],
	);

	/** Freeze live setup for a manual (non-gesture) history diff. */
	const snapshotLiveSetup = useCallback((): GestureCapture => {
		const state = useSetupStore.getState();
		return snapshotSetup(state.cards, state.folders, state.itemOrder);
	}, []);

	/**
	 * Diff a manual snapshot against live state and commit one atomic entry
	 * (announced with Undo). Returns whether anything was committed.
	 */
	const commitManualHistory = useCallback(
		(before: GestureCapture, summary: HistorySummary): boolean => {
			const live = useSetupStore.getState();
			const entry = buildHistoryEntry(
				before,
				live.cards,
				live.folders,
				live.itemOrder,
				summary,
			);
			if (!entry) return false;
			useHistoryStore.getState().commit(entry);
			return true;
		},
		[],
	);

	// Direct folder creation (no Settings modal): create "New Folder",
	// navigate so the new item is visible, then immediately enter inline
	// rename, Vivaldi-style. The creation itself commits one history entry
	// (the follow-up rename commits its own when confirmed).
	const handleNewSubfolder = useCallback(
		(parentId: string | null) => {
			const before = snapshotLiveSetup();
			const id = addFolder("New Folder", parentId);
			commitManualHistory(before, {
				kind: "create",
				total: 1,
				cardCount: 0,
				folderCount: 0,
				label: "New Folder",
			});
			handleSelectFolder(parentId ?? id);
			beginRename({ kind: "folder", id });
		},
		[
			addFolder,
			beginRename,
			handleSelectFolder,
			snapshotLiveSetup,
			commitManualHistory,
		],
	);

	// Drag a nested folder onto a tab edge: hoist it to root at that position.
	// One entry covering both the reparent and the tab-bar reorder.
	const handleMoveFolderToRoot = useCallback(
		(folderId: string, targetId: string, position: "before" | "after") => {
			const before = takeGestureCapture() ?? snapshotLiveSetup();
			const name = useSetupStore
				.getState()
				.folders.find((f) => f.id === folderId)?.name;
			moveFolders([folderId], null);
			reorderFolders(folderId, targetId, position);
			commitManualHistory(before, {
				kind: "move",
				total: 1,
				cardCount: 0,
				folderCount: 1,
				dest: "Top level",
				label: name,
			});
		},
		[moveFolders, reorderFolders, commitManualHistory, snapshotLiveSetup],
	);

	// Tab-bar root reorder during a tab drag. H4: hovers are visual-only
	// previews (order-array write; legacy fields and history untouched); the
	// DROP commits once via reorderItems + the capture diff. Undo now always
	// restores the final position, and every intermediate hover is covered.
	const handleReorderTabFolders = useCallback(
		(fromId: string, toId: string, position: "before" | "after" = "before") => {
			previewReorderItems(
				ROOT_CONTAINER,
				{ kind: "folder", id: fromId },
				{ kind: "folder", id: toId },
				position,
			);
		},
		[previewReorderItems],
	);

	// The gap drop. Reordering roots rewrites the top level's order and
	// nothing else: hierarchy is untouched, so no folder changes parent and
	// the tab set is identical before and after. The gesture capture frozen
	// at dragstart diffs against this final state, so however many gaps the
	// pointer crossed, the user gets exactly one entry to undo.
	const handleCommitReorderTabFolders = useCallback(
		(fromId: string, toId: string, position: "before" | "after" = "before") => {
			const before = takeGestureCapture() ?? snapshotLiveSetup();
			reorderItems(
				ROOT_CONTAINER,
				{ kind: "folder", id: fromId },
				{ kind: "folder", id: toId },
				position,
			);
			commitManualHistory(before, {
				kind: "reorder",
				total: 1,
				cardCount: 0,
				folderCount: 1,
				container: "Top level",
			});
		},
		[reorderItems, commitManualHistory, snapshotLiveSetup],
	);

	// Folder deletion captures its atomic restore INSIDE the store action
	// (H2), so every path — grid, settings pane, future callers — gets the
	// same one-entry history and P3 tombstoned thumbnails. This handler only
	// routes the id.
	const handleDeleteFolder = useCallback(
		(id: string) => {
			deleteFolder(id);
		},
		[deleteFolder],
	);

	// Overflow "add folder" row: same reversible create as any other entry.
	const handleAddRootFolder = useCallback(
		(name: string): string => {
			const before = snapshotLiveSetup();
			const id = addFolder(name, null);
			commitManualHistory(before, {
				kind: "create",
				total: 1,
				cardCount: 0,
				folderCount: 0,
				label: name,
			});
			return id;
		},
		[addFolder, commitManualHistory, snapshotLiveSetup],
	);

	const isRootFolder = useCallback(
		(id: string) => rootFolders.some((f) => f.id === id),
		[rootFolders],
	);

	// Keyboard shortcut: Ctrl+K / Cmd+K opens local search.
	// M15: skipped while typing in an editable field (rename, search input,
	// contenteditable) — the shortcut used to steal focus mid-typing.
	useEffect(() => {
		return bindSearchShortcut(document, shortcutEnabled, handleOpenSearch);
	}, [handleOpenSearch, shortcutEnabled]);

	// Native scrolling owns all hero movement. React only observes the one
	// discrete boundary that changes the compact Search affordance.
	const speedDialScrollRef = useRef<HTMLDivElement>(null);
	const gridSectionRef = useRef<HTMLDivElement>(null);
	/**
	 * Return-clamp physical boundary (rework 13). While a deep-born touch
	 * gesture runs, the hero's layout box above the grid is shifted up by
	 * the grid rest (`offset`) and the scroller offset is reduced by the
	 * same amount: every pixel stays where it was, but the scroller's
	 * native minimum (0) now IS the grid rest. The compositor's drag and
	 * fling physically stop there — no painted frame can pass the rest
	 * toward the hero, even under a main-thread stall. 0 = normal coords.
	 * App scroll math stays in logical coordinates through read/write
	 * helpers; the raw scroller offset is logical − returnClampRef.
	 */
	const returnClampRef = useRef(0);
	const returnClampIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
		null,
	);
	const reduceMotion = useReducedMotion() ?? false;
	/**
	 * Layout offset of the grid section inside the scroller. The offsetTop
	 * chain ignores the section entrance transform — rect math would chase
	 * the animation (±12px) and could pin the section boundary on the
	 * wrong side permanently.
	 */
	const gridLayoutOffsetTop = useCallback((): number | null => {
		const grid = gridSectionRef.current;
		const scroller = speedDialScrollRef.current;
		if (!grid || !scroller) return null;
		let top = 0;
		let node: HTMLElement | null = grid;
		while (node && node !== scroller) {
			top += node.offsetTop;
			node = node.offsetParent as HTMLElement | null;
		}
		return node === scroller ? top + returnClampRef.current : null;
	}, []);
	/**
	 * One-gesture section flight: a spring stepped per presented frame
	 * outside React (direct writes, never setState). Native scroll starts
	 * every gesture; the flight only completes the remaining distance to
	 * the section landing. A new pointer grab cancels it in place (the last
	 * written offset is the handoff — no jump), and a reverse wheel burst
	 * retargets the same spring with its velocity.
	 */
	const sectionFlightRef = useRef<SectionFlightState | null>(null);
	const sectionFlightTargetRef = useRef<number | null>(null);
	/** Self-reference for the deferred-takeoff retry (see startSectionFlight). */
	const startSectionFlightRef = useRef<
		| ((
				target: number,
				velocityPxS?: number,
				options?: { crossing?: boolean },
		  ) => void)
		| null
	>(null);
	/**
	 * Takeoff must never commit in the same frame as flip / chrome visual
	 * work (the stuck-flip deferred toolbar paint is a long raster frame on
	 * device): a flight transform committed at the tail of that frame would
	 * paint the takeoff offset negotiated 80-100ms earlier, rewinding the
	 * compositor frames that kept scrolling natively meanwhile. Requests that
	 * arrive during such a frame are parked and launched on the first quiet
	 * frame with a fresh live offset.
	 */
	const heavyVisualAtRef = useRef(0);
	const pendingFlightRef = useRef<{
		target: number;
		velocityPxS?: number;
		crossing: boolean;
	} | null>(null);
	const pendingFlightRafRef = useRef<number | null>(null);
	/**
	 * Flight presentation, composited. While a spring runs the home stack is
	 * translated by (flight base − presented) and the scroller stays frozen
	 * at the base; scrollTop is written ONCE more at landing (or cancel) to
	 * the offset the stage was already showing, so the handoff to native
	 * scroll is invisible. The scroller is overflow-locked for the flight.
	 * A compositor fling tick that lands before the lock commits (or during
	 * a long main-thread frame) is ADOPTED as the new base + presented
	 * position while it moves toward the landing — never rewound by a pin,
	 * which painted a backwards jump on device. The compact scroll range is
	 * clamped at the landing while crossing, so the compositor can never
	 * paint past the rest either.
	 */
	const frameRef = useRef<HTMLDivElement>(null);
	const appToolbarRef = useRef<HTMLDivElement>(null);
	const heroSectionRef = useRef<HTMLElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	/** Logical scroller offset helpers (see returnClampRef). */
	const readScrollTop = useCallback(
		(scroller: HTMLElement | null = speedDialScrollRef.current) =>
			scroller ? scroller.scrollTop + returnClampRef.current : 0,
		[],
	);
	const writeScrollTop = useCallback(
		(value: number, scroller: HTMLElement | null = speedDialScrollRef.current) => {
			if (scroller) scroller.scrollTop = value - returnClampRef.current;
		},
		[],
	);
	// Browser-Back session reads/writes go through these refs (assigned
	// during render, before any effect or navigation callback can fire).
	readFolderScrollRef.current = () => readScrollTop();
	writeFolderScrollRef.current = (value) => writeScrollTop(value);
	const enterReturnClamp = useCallback((offset: number) => {
		const scroller = speedDialScrollRef.current;
		const hero = heroSectionRef.current;
		if (!scroller || !hero || offset <= 0) return;
		if (returnClampRef.current === offset) return;
		const logicalY = scroller.scrollTop + returnClampRef.current;
		if (logicalY <= offset) return;
		returnClampRef.current = offset;
		scroller.dataset.returnClampOffset = String(offset);
		hero.style.marginTop = `${-offset}px`;
		scroller.scrollTop = logicalY - offset;
	}, []);
	const exitReturnClamp = useCallback(() => {
		const offset = returnClampRef.current;
		if (!offset) return;
		const scroller = speedDialScrollRef.current;
		const hero = heroSectionRef.current;
		if (returnClampIdleTimerRef.current !== null) {
			clearTimeout(returnClampIdleTimerRef.current);
			returnClampIdleTimerRef.current = null;
		}
		const logicalY = scroller ? scroller.scrollTop + offset : 0;
		returnClampRef.current = 0;
		if (scroller) delete scroller.dataset.returnClampOffset;
		if (hero) hero.style.marginTop = "";
		if (scroller) scroller.scrollTop = logicalY;
	}, []);
	const scheduleReturnClampExit = useCallback(() => {
		if (returnClampIdleTimerRef.current !== null)
			clearTimeout(returnClampIdleTimerRef.current);
		returnClampIdleTimerRef.current = setTimeout(() => {
			returnClampIdleTimerRef.current = null;
			if (!returnClampRef.current) return;
			if (sectionPointerDownRef.current) return;
			if (gateEnabledRef.current && sectionGateRef.current.shut) return;
			exitReturnClamp();
		}, 160);
	}, [exitReturnClamp]);
	const flightPresentedRef = useRef<number | null>(null);
	/** Frozen scroller offset for the flight (re-based on adopted drift). */
	const flightBaseRef = useRef<number | null>(null);
	const flightSearchBarRef = useRef<HTMLElement | null>(null);
	const flightStuckBandRef = useRef<HTMLElement | null>(null);
	/**
	 * Touchmove velocity tracker (px/s, + = toward grid): finger events
	 * arrive at touch-sample cadence independent of frame cadence, so
	 * this stays truthful on the strongest flicks where per-frame
	 * scrollTop deltas exceed the old 120px teleport guard and blinded
	 * the crossing lead (the native fling then painted deep past the
	 * landing before any flight engaged — device-measured).
	 */
	const touchVelSamplesRef = useRef<Array<{ y: number; t: number }>>([]);
	const touchVelocityRef = useRef(0);
	/**
	 * Boundary thresholds cached by the scroll observers. The flight reads
	 * them to flip the stuck-search / grid-section state from its presented
	 * offset without a layout read; the scroll observers themselves only
	 * re-measure when the layout actually changed.
	 */
	const sectionBoundaryRef = useRef<{
		stuck: number | null;
		compact: number | null;
		grid: number | null;
	}>({ stuck: null, compact: null, grid: null });
	const sectionPointerDownRef = useRef(false);
	const inputModalityRef = useRef<{
		kind: "touch" | "wheel" | "keyboard" | "none";
		at: number;
	}>({ kind: "none", at: 0 });
	// One accumulator for every wheel branch: a reverse burst that
	// straddles the flight's completion keeps counting instead of
	// splitting across trackers and never reaching the intent threshold.
	const wheelIntentRef = useRef<WheelAccumulation>({ sum: 0, startedAt: 0 });
	/**
	 * Where the current gesture stream started (deep / at the grid rest /
	 * top zone / hero), classified once at its first event. Deep-born
	 * streams capture AT the grid rest instead of crossing to the hero;
	 * only rest/zone-born gestures may fly home. Cleared by reclassification
	 * at the next gesture start (pointerdown or wheel after the quiet gap).
	 */
	const gestureOriginRef = useRef<GestureOrigin>("hero");
	const lastMotionAtRef = useRef(0);
	const reduceMotionRef = useRef(reduceMotion);
	reduceMotionRef.current = reduceMotion;

	const classifyGestureNow = useCallback(() => {
		const scroller = speedDialScrollRef.current;
		if (!scroller) return;
		// Prefer the observer-cached threshold: reading offsetTop here dirtied
		// nothing but still forced a full layout on the touchstart frame.
		const cached = sectionBoundaryRef.current.grid;
		let gridThreshold = cached;
		if (gridThreshold === null) {
			const offset = gridLayoutOffsetTop();
			if (offset === null) return;
			gridThreshold = gridSectionScrollTop({
				gridOffsetTop: offset,
				compact: twoSectionCompactRef.current,
			});
		}
		gestureOriginRef.current = classifyGestureOrigin({
			scrollTop: readScrollTop(scroller),
			gridThreshold,
			quietMs: performance.now() - lastMotionAtRef.current,
		});
	}, [gridLayoutOffsetTop, readScrollTop]);

	/**
	 * Gesture gate (see lib/two-section): a crossing consumes its gesture.
	 * On compact two-section the scroller is also locked (overflow-y hidden
	 * while shut), which cancels the phone's compositor momentum outright;
	 * the pin remains as a second line so the grid's own offset stays at
	 * exactly 0 for the rest of the spent gesture. The gate reopens on a new
	 * contact, or after landing + release + the decay quiet window.
	 */
	const sectionGateRef = useRef<SectionGestureGate>(SECTION_GATE_OPEN);
	const gateEnabledRef = useRef(false);
	gateEnabledRef.current = twoSectionCompact;
	const twoSectionCompactRef = useRef(twoSectionCompact);
	twoSectionCompactRef.current = twoSectionCompact;
	const twoSectionLayoutRef = useRef(twoSectionLayout);
	twoSectionLayoutRef.current = twoSectionLayout;
	const stuckPresentationRef = useRef(stuckPresentation);
	stuckPresentationRef.current = stuckPresentation;
	const gateMotionAtRef = useRef(0);

	/**
	 * Compact landing clamp: while the page is on the hero side of the grid
	 * (hero active, crossing flight in progress, or the spent gesture's gate
	 * still shut after landing) the grid section's box ends exactly at the
	 * compact landing, so the scroller's native range stops there. The
	 * compositor fling — including frames the main thread cannot service
	 * during the stuck-flip raster — physically cannot paint past the rest.
	 * The clip edge sits at/below the viewport bottom until the landing, so
	 * nothing visible is hidden and both rests keep their exact geometry.
	 */
	const syncGridClamp = useCallback(() => {
		const frame = frameRef.current;
		if (!frame) return;
		const clamped =
			twoSectionCompactRef.current &&
			(!gridSectionActiveRef.current ||
				flightDirectionRef.current !== null ||
				flightPresentedRef.current !== null ||
				sectionGateRef.current.shut);
		setDomAttribute(frame, "data-grid-clamped", clamped ? "true" : null);
	}, []);

	/**
	 * Deferred visual writes (toolbar flags, hero dim, pager/engaged
	 * attrs): flipping every gate in one frame measured a 50-90ms hitch
	 * on device at the stuck flip (style invalidation across
	 * anchor/toolbar/band/stage/hero subtrees at once). The essential
	 * writes (anchor stick, band fade, stage) land in the flip frame;
	 * the rest land one frame later — invisible during scroll motion
	 * (pills mount 16ms after the bar sticks, dim/pager transitions are
	 * 180-220ms anyway). A new applyFrameVisuals flushes a pending
	 * defer first so state never goes stale.
	 */
	const deferredVisualsRafRef = useRef<number | null>(null);
	const deferred2VisualsRafRef = useRef<number | null>(null);
	const deferredSyncCompactRef = useRef(false);
	/**
	 * Stage 1 of the deferral (one frame after the flip): stuck band +
	 * toolbar flags (pills mount). Stage 2 (applyDeferredVisuals, one
	 * more frame): grid-engaged/pager (desktop) + hero dim. Splitting
	 * the flip across three frames keeps each frame's invalidation +
	 * raster inside budget on device (measured: single-frame flip
	 * 50-90ms, two-frame split still ~90ms on the deferred frame).
	 *
	 * The band's frost is permanent CSS on the stuck rule (product.css
	 * --stuck-band-blur): tint, mask and blur all land with the flip and
	 * stay for every stuck frame. There is no JS timing to manage — the
	 * earlier idle-gated frost (~1s late, vanishing mid-scroll) and its
	 * per-scroll-event timer churn are gone by construction.
	 */
	const applyToolbarVisuals = useCallback(() => {
		heavyVisualAtRef.current = performance.now();
		const layout = twoSectionLayoutRef.current;
		const stuckNow = searchStuckRef.current;
		const presentation = stuckPresentationRef.current;
		const stageEl = stageRef.current;
		if (stageEl) {
			const bandEl = stageEl.querySelector<HTMLElement>(
				".speed-dial-stuck-band",
			);
			if (bandEl) {
				const bandOn = layout && twoSectionCompactRef.current && stuckNow;
				setDomAttribute(bandEl, "data-stuck-band", bandOn ? "true" : null);
			}
		}
		const visual = sectionVisualState({
			enabled: layout,
			compactViewport: twoSectionCompactRef.current,
			searchStuck: searchStuckRef.current,
			gridSectionActive: gridSectionActiveRef.current,
			flightDirection: flightDirectionRef.current,
		});
		const toolbar = appToolbarRef.current;
		if (toolbar) {
			if (deferredSyncCompactRef.current) {
				deferredSyncCompactRef.current = false;
				const compactSpan = toolbar.querySelector<HTMLElement>(
					"[data-speed-dial-navigation] > :first-child > :first-child > span",
				);
				if (compactSpan) {
					setDomAttribute(
						compactSpan,
						"data-compact-search",
						compactSearchRef.current ? "true" : "false",
					);
				}
			}
			setDomAttribute(
				toolbar,
				"data-navbar-visible",
				layout ? (visual.navbarVisible ? "true" : "false") : null,
			);
			setDomAttribute(
				toolbar,
				"data-stuck-toolbar",
				stuckNow && presentation === "top"
					? twoSectionCompactRef.current
						? "top-compact"
						: "top"
					: null,
			);
			const desktopTwoSection = layout && !twoSectionCompactRef.current;
			setDomAttribute(
				toolbar,
				"data-search-compact",
				desktopTwoSection
					? compactSearchRef.current
						? "true"
						: "false"
					: null,
			);
		}
	}, []);
	const applyDeferredVisuals = useCallback(() => {
		deferred2VisualsRafRef.current = null;
		heavyVisualAtRef.current = performance.now();
		const layout = twoSectionLayoutRef.current;
		const stuckNow = searchStuckRef.current;
		const visual = sectionVisualState({
			enabled: layout,
			compactViewport: twoSectionCompactRef.current,
			searchStuck: searchStuckRef.current,
			gridSectionActive: gridSectionActiveRef.current,
			flightDirection: flightDirectionRef.current,
		});
		const grid = gridSectionRef.current;
		if (grid) {
			if (!twoSectionCompactRef.current) {
				setDomAttribute(
					grid,
					"data-grid-engaged",
					layout ? (visual.gridEngaged ? "true" : "false") : null,
				);
				const pagerEl = grid.querySelector<HTMLElement>(
					'[data-folder-pager-stage="true"]',
				);
				if (pagerEl) {
					setDomAttribute(
						pagerEl,
						"data-stuck-pager",
						stuckNow ? "true" : null,
					);
				}
			}
		}
		const hero = heroSectionRef.current;
		if (hero) {
			const dimValue = visual.heroDim ? "true" : "false";
			const groups = hero.querySelectorAll<HTMLElement>(
				":scope > .speed-dial-hero > :not(.speed-dial-search-anchor), :scope > .speed-dial-quick-links, :scope > .speed-dial-widget-section",
			);
			for (const group of groups) {
				setDomAttribute(group, "data-hero-dim", dimValue);
			}
		}
	}, []);
	const flushDeferredVisuals = useCallback(() => {
		if (
			deferredVisualsRafRef.current === null &&
			deferred2VisualsRafRef.current === null
		)
			return;
		if (deferredVisualsRafRef.current !== null) {
			cancelAnimationFrame(deferredVisualsRafRef.current);
			deferredVisualsRafRef.current = null;
		}
		if (deferred2VisualsRafRef.current !== null) {
			cancelAnimationFrame(deferred2VisualsRafRef.current);
			deferred2VisualsRafRef.current = null;
		}
		applyToolbarVisuals();
		applyDeferredVisuals();
	}, [applyDeferredVisuals, applyToolbarVisuals]);
	const scheduleDeferredVisuals = useCallback(
		(syncCompactSearch: boolean) => {
			if (syncCompactSearch) deferredSyncCompactRef.current = true;
			if (deferredVisualsRafRef.current !== null) return;
			deferredVisualsRafRef.current = requestAnimationFrame(() => {
				deferredVisualsRafRef.current = null;
				applyToolbarVisuals();
				deferred2VisualsRafRef.current = requestAnimationFrame(() => {
					applyDeferredVisuals();
				});
			});
		},
		[applyDeferredVisuals, applyToolbarVisuals],
	);
	/**
	 * Pre-warms the pills layer raster at gesture start: the pills mount
	 * (opacity flip) in the stuck-flip frame, and their first raster
	 * measured ~25ms of the flip hitch. Rendering the hidden inner at
	 * 0.1% opacity for the gesture's first frames pays that raster while
	 * the finger is still near the hero top, far from the flip line; the
	 * inline value clears as soon as the real mount state takes over.
	 */
	const prewarmTokenRef = useRef(0);
	const prewarmToolbarPills = useCallback(() => {
		const inner = toolbarInnerRef.current;
		const toolbar = appToolbarRef.current;
		if (!inner || !toolbar) return;
		if (toolbar.getAttribute("data-navbar-visible") === "true") return;
		const token = ++prewarmTokenRef.current;
		inner.style.opacity = "0.01";
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (prewarmTokenRef.current !== token) return;
				if (toolbar.getAttribute("data-navbar-visible") !== "true") {
					inner.style.opacity = "";
				}
			});
		});
	}, []);

	/**
	 * One owner for the flight's visual data-* attributes (frame + hero).
	 * Writes are direct and idempotent: no React render, no flush. The
	 * pure sectionVisualState keeps the attribute truth and the settled
	 * React state in lockstep, so the post-landing sync swaps nothing.
	 * syncCompactSearch stays false during flight so the Search morph does
	 * not run inside the travel.
	 */
	const applyFrameVisuals = useCallback(
		(syncCompactSearch = true) => {
			heavyVisualAtRef.current = performance.now();
			flushDeferredVisuals();
			const frame = frameRef.current;
			if (!frame) return;
			const layout = twoSectionLayoutRef.current;
			const visual = sectionVisualState({
				enabled: layout,
				compactViewport: twoSectionCompactRef.current,
				searchStuck: searchStuckRef.current,
				gridSectionActive: gridSectionActiveRef.current,
				flightDirection: flightDirectionRef.current,
			});
			setDomAttribute(
				frame,
				"data-section-flying",
				visual.flying ? "true" : null,
			);
			setDomAttribute(
				frame,
				"data-flight-direction",
				visual.flying ? flightDirectionRef.current : null,
			);
			setDomAttribute(frame, "data-grid-section", visual.gridSection);
			// Stuck/compact flags live on the elements they gate — never on the
			// frame: an ancestor attr flip invalidates style for the whole
			// frame subtree (measured 50-90ms on device at the flip frame =
			// the visible scroll hitch). Per-element attrs scope that to the
			// gated subtrees only.
			const stuckNow = searchStuckRef.current;
			const presentation = stuckPresentationRef.current;
			const anchorEl = searchAnchorRef.current;
			if (anchorEl) {
				setDomAttribute(
					anchorEl,
					"data-stuck-anchor",
					stuckNow
						? presentation === "under-navbar" && compactSearchRef.current
							? "under-navbar-compact"
							: presentation !== "none"
								? presentation
								: null
						: null,
				);
			}
			const stageEl = stageRef.current;
			if (stageEl) {
				setDomAttribute(stageEl, "data-stuck-stage", stuckNow ? "true" : null);
			}
			syncGridClamp();
			// Toolbar flags (navbar-visible, chips-lane drop, desktop compact
			// handoff), grid-engaged (desktop), pager attr and hero dim land
			// next frame (see applyDeferredVisuals): spreading the flip's
			// invalidation across two frames keeps either frame inside the
			// budget on device. Pills mount one frame after the bar sticks —
			// invisible during scroll motion.
			scheduleDeferredVisuals(syncCompactSearch);
		},
		[flushDeferredVisuals, scheduleDeferredVisuals, syncGridClamp],
	);

	// Initial attributes before paint, and whenever the settled logical
	// state or layout mode changes outside a flight.
	useLayoutEffect(() => {
		applyFrameVisuals(true);
	}, [applyFrameVisuals, twoSectionLayout, twoSectionCompact, restMode]);
	const gateDecayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	/** Locks/unlocks native scrolling while compact two-section gate is shut. */
	const syncGateLock = useCallback(() => {
		const scroller = speedDialScrollRef.current;
		if (!scroller) return;
		// The overflow lock freezes native scroll while the gesture gate is shut
		// AND while any section flight is presenting: with the scroller held at
		// the flight base, leftover compositor momentum writing scrollTop under
		// the stage would drift the base and snap at landing.
		const locked =
			(gateEnabledRef.current && sectionGateRef.current.shut) ||
			sectionFlightRef.current !== null ||
			flightPresentedRef.current !== null;
		if (locked) {
			if (scroller.style.overflowY !== "hidden")
				scroller.style.overflowY = "hidden";
		} else if (scroller.style.overflowY === "hidden") {
			scroller.style.overflowY = "";
		}
		syncGridClamp();
	}, [syncGridClamp]);

	const clearGateDecay = useCallback(() => {
		if (gateDecayTimerRef.current !== null) {
			clearTimeout(gateDecayTimerRef.current);
			gateDecayTimerRef.current = null;
		}
	}, []);

	/** Opens the gate once the spent gesture's momentum has decayed. */
	const scheduleGateDecay = useCallback(() => {
		if (!gateEnabledRef.current) return;
		if (gateDecayTimerRef.current !== null)
			clearTimeout(gateDecayTimerRef.current);
		gateMotionAtRef.current = performance.now();
		const tick = () => {
			gateDecayTimerRef.current = null;
			if (!gateEnabledRef.current) return;
			const gate = sectionGateRef.current;
			if (!gate.shut) return;
			const quietMs = performance.now() - gateMotionAtRef.current;
			if (
				!shouldOpenGateAfterDecay({
					gate,
					quietMs,
				})
			) {
				gateDecayTimerRef.current = setTimeout(
					tick,
					Math.max(20, SECTION_GATE_DECAY_MS - quietMs),
				);
				return;
			}
			if (returnClampRef.current > 0) exitReturnClamp();
			sectionGateRef.current = openSectionGate();
			syncGateLock();
		};
		gateDecayTimerRef.current = setTimeout(tick, SECTION_GATE_DECAY_MS);
	}, [exitReturnClamp, syncGateLock]);

	/** Clamps scrollTop back to the gate landing when the spent gesture drifts. */
	const pinGatedScroll = useCallback(() => {
		if (!sectionGateRef.current.shut) return;
		const scroller = speedDialScrollRef.current;
		if (!scroller) return;
		const pin = gateScrollPin(sectionGateRef.current, readScrollTop(scroller));
		if (pin !== null) {
			writeScrollTop(pin, scroller);
			gateMotionAtRef.current = performance.now();
		}
	}, [readScrollTop, writeScrollTop]);

	const stopSectionFlight = useCallback(() => {
		const flight = sectionFlightRef.current;
		if (flight) {
			flight.stopped = true;
			if (flight.raf !== null) cancelAnimationFrame(flight.raf);
			flight.raf = null;
		}
		sectionFlightRef.current = null;
		sectionFlightTargetRef.current = null;
		flightDirectionRef.current = null;
	}, []);

	/** True while the flight owns presentation (spring, transform or lock). */
	const sectionFlightActiveNow = useCallback(
		() =>
			flightDirectionRef.current !== null ||
			sectionFlightRef.current !== null ||
			flightPresentedRef.current !== null,
		[],
	);

	const sectionSyncRafRef = useRef<number | null>(null);
	const sectionSyncIdleRef = useRef<number | null>(null);
	const sectionSyncTimerRef = useRef<number | null>(null);

	const clearSectionStateSync = useCallback(() => {
		if (sectionSyncRafRef.current !== null) {
			cancelAnimationFrame(sectionSyncRafRef.current);
			sectionSyncRafRef.current = null;
		}
		if (sectionSyncIdleRef.current !== null) {
			if (typeof window.cancelIdleCallback === "function") {
				window.cancelIdleCallback(sectionSyncIdleRef.current);
			} else {
				clearTimeout(sectionSyncIdleRef.current);
			}
			sectionSyncIdleRef.current = null;
		}
		if (sectionSyncTimerRef.current !== null) {
			clearTimeout(sectionSyncTimerRef.current);
			sectionSyncTimerRef.current = null;
		}
	}, []);

	/**
	 * Commits the boundary state React renders from (stuck search, Search
	 * morph, section state). Called AFTER the visual landing, never inside a
	 * flight frame: takeoff and landing apply their state directly on the
	 * DOM so no render/reconcile runs on the compositor's critical path.
	 */
	const flushSectionStateSync = useCallback(() => {
		if (sectionFlightActiveNow() || sectionPointerDownRef.current) return;
		const current = getSectionBoundaryState();
		const nextCompact = compactSearchRef.current;
		const nextStuck = searchStuckRef.current;
		const nextGrid = gridSectionActiveRef.current;
		if (
			current.compactSearch === nextCompact &&
			current.searchStuck === nextStuck &&
			current.gridSectionActive === nextGrid
		) {
			return;
		}
		// Attr first, then the tiny store subscription (Search morph/toolbar
		// guard). Neither touches the App tree, so the sync costs no long
		// task and lands after the visual settle.
		applyFrameVisuals(true);
		setSectionBoundaryState({
			compactSearch: nextCompact,
			searchStuck: nextStuck,
			gridSectionActive: nextGrid,
		});
	}, [applyFrameVisuals, sectionFlightActiveNow]);

	const scheduleSectionStateSync = useCallback(() => {
		if (
			sectionSyncRafRef.current !== null ||
			sectionSyncIdleRef.current !== null ||
			sectionSyncTimerRef.current !== null
		)
			return;
		const run = () => {
			sectionSyncIdleRef.current = null;
			sectionSyncTimerRef.current = null;
			flushSectionStateSync();
		};
		sectionSyncRafRef.current = requestAnimationFrame(() => {
			sectionSyncRafRef.current = null;
			if (sectionFlightActiveNow()) return;
			if (typeof window.requestIdleCallback === "function") {
				sectionSyncIdleRef.current = window.requestIdleCallback(run, {
					timeout: 180,
				});
			} else {
				sectionSyncTimerRef.current = window.setTimeout(run, 0);
			}
		});
	}, [flushSectionStateSync, sectionFlightActiveNow]);

	/**
	 * Visual boundaries applied directly during a flight: refs update
	 * immediately (the spring's pin/counter-translation reads them) and the
	 * frame data-* attributes change by direct DOM write so CSS answers on
	 * the compositor. No setState, no flushSync — React syncs after landing.
	 * data-compact-search is intentionally left for the post-landing sync so
	 * the Search morph never runs inside the flight.
	 */
	const applyVisualBoundariesAt = useCallback(
		(y: number) => {
			const bounds = sectionBoundaryRef.current;
			let changed = false;
			if (bounds.compact !== null) {
				const next = y >= bounds.compact;
				if (compactSearchRef.current !== next) {
					compactSearchRef.current = next;
					changed = true;
				}
			}
			if (bounds.stuck !== null) {
				const next = y >= bounds.stuck;
				if (searchStuckRef.current !== next) {
					searchStuckRef.current = next;
					changed = true;
				}
			}
			if (bounds.grid !== null) {
				const next = y + SECTION_GRID_BOUNDARY_TOLERANCE_PX >= bounds.grid;
				if (gridSectionActiveRef.current !== next) {
					gridSectionActiveRef.current = next;
					changed = true;
				}
			}
			if (changed) applyFrameVisuals(false);
			return changed;
		},
		[applyFrameVisuals],
	);

	/** Drops the flight transform and hands the stage back to layout. */
	const clearFlightStage = useCallback(() => {
		const stage = stageRef.current;
		if (stage) {
			stage.style.transform = "";
			stage.style.willChange = "";
		}
		const bar = flightSearchBarRef.current;
		if (bar) bar.style.transform = "";
		const band = flightStuckBandRef.current;
		if (band) band.style.transform = "";
		flightSearchBarRef.current = null;
		flightStuckBandRef.current = null;
		flightBaseRef.current = null;
		if (deferredVisualsRafRef.current !== null) {
			cancelAnimationFrame(deferredVisualsRafRef.current);
			deferredVisualsRafRef.current = null;
		}
		if (deferred2VisualsRafRef.current !== null) {
			cancelAnimationFrame(deferred2VisualsRafRef.current);
			deferred2VisualsRafRef.current = null;
		}
		deferredSyncCompactRef.current = false;
		flightPresentedRef.current = null;
	}, []);

	const cancelSectionFlight = useCallback(() => {
		pendingFlightRef.current = null;
		if (pendingFlightRafRef.current !== null) {
			cancelAnimationFrame(pendingFlightRafRef.current);
			pendingFlightRafRef.current = null;
		}
		const presented = flightPresentedRef.current;
		const wasFlying =
			sectionFlightRef.current !== null ||
			presented !== null ||
			flightDirectionRef.current !== null;
		if (!wasFlying) {
			// A plain grab at rest must not touch the stage/bar styles: writing
			// them here dirtied layout right before the origin classification's
			// offsetTop read, forcing a full-page layout on the touchstart
			// frame (the first-touch long task).
			sectionGateRef.current = openSectionGate();
			clearGateDecay();
			syncGateLock();
			return;
		}
		stopSectionFlight();
		clearFlightStage();
		if (presented !== null) {
			// The handoff is the offset the stage is already showing — one
			// write, no layout/paint gap, so the grab never jumps.
			applyVisualBoundariesAt(presented);
			const scroller = speedDialScrollRef.current;
			if (scroller) writeScrollTop(presented, scroller);
		}
		applyFrameVisuals(false);
		scheduleSectionStateSync();
		if (twoSectionLayoutRef.current) {
			const inner = toolbarInnerRef.current;
			if (inner) {
				inner.style.opacity = "";
				inner.style.transform = "";
			}
		}
		// An interrupted flight hands the section back to the user: the
		// pin/lock must never fight the hand that grabbed it.
		sectionGateRef.current = openSectionGate();
		clearGateDecay();
		syncGateLock();
	}, [
		applyFrameVisuals,
		applyVisualBoundariesAt,
		clearFlightStage,
		clearGateDecay,
		scheduleSectionStateSync,
		stopSectionFlight,
		syncGateLock,
	]);
	cancelFlightRef.current = cancelSectionFlight;

	const startSectionFlight = useCallback(
		(
			target: number,
			initialVelocityPxS?: number,
			options?: { crossing?: boolean },
		) => {
			const scroller = speedDialScrollRef.current;
			if (!scroller) return;
			if (!twoSectionLayoutRef.current) return;
			const retargetingNow = sectionFlightRef.current !== null;
			const visualBusy = () =>
				deferredVisualsRafRef.current !== null ||
				deferred2VisualsRafRef.current !== null ||
				performance.now() - heavyVisualAtRef.current < 12;
			if (!reduceMotion && !retargetingNow && visualBusy()) {
				// Park the takeoff for the next quiet frame (see pendingFlightRef):
				// the flip/deferred chrome paint is a long frame on device, and a
				// flight transform committed with it would rewind the native
				// compositor frames painted while that frame was stalled.
				pendingFlightRef.current = {
					target,
					velocityPxS: initialVelocityPxS,
					crossing: Boolean(options?.crossing),
				};
				if (pendingFlightRafRef.current === null) {
					const retry = () => {
						pendingFlightRafRef.current = null;
						const pending = pendingFlightRef.current;
						if (!pending) return;
						if (
							deferredVisualsRafRef.current !== null ||
							deferred2VisualsRafRef.current !== null ||
							performance.now() - heavyVisualAtRef.current < 12
						) {
							pendingFlightRafRef.current = requestAnimationFrame(retry);
							return;
						}
						pendingFlightRef.current = null;
						startSectionFlightRef.current?.(
							pending.target,
							pending.velocityPxS,
							{ crossing: pending.crossing },
						);
					};
					pendingFlightRafRef.current = requestAnimationFrame(retry);
				}
				return;
			}
			pendingFlightRef.current = null;
			// The band frost is permanent CSS (it re-filters its scrolling
			// backdrop every flight frame at the measured --stuck-band-blur
			// cost) — no JS frost lifecycle at takeoff or landing.
			clearSectionStateSync();
			// Read the live offset ONCE before any style write (the overflow
			// lock / transform writes would dirty style; reading after them
			// forces a synchronous layout on the takeoff frame).
			let from = readScrollTop(scroller);
			// A crossing spends the gesture: shut the gate before the spring
			// takes over, so the deltas still streaming from this gesture are
			// pinned at the landing instead of scrolling the grid's items.
			// Navbar landings (folder choice, back) are not gestures.
			const crossingGate =
				Boolean(options?.crossing) && gateEnabledRef.current;
			if (crossingGate) {
				sectionGateRef.current = closeSectionGate({
					landing: target,
					direction: target > 0 ? "to-grid" : "to-hero",
					flying: true,
					contactActive: sectionPointerDownRef.current,
				});
				gateMotionAtRef.current = performance.now();
				clearGateDecay();
				// The scrollTop that tripped the crossing may already sit past
				// the landing (a fast drag clears the last px in one frame).
				// Fold it back BEFORE the spring starts so no paint shows the
				// grid's items scrolled even one pixel.
				const overshoot = target > 0 ? from - target : target - from;
				if (overshoot > 0) {
					from = target;
					writeScrollTop(target, scroller);
				}
			}
			if (reduceMotion) {
				// Still one gesture, zero travel: land instantly.
				stopSectionFlight();
				clearFlightStage();
				syncGateLock();
				applyVisualBoundariesAt(target);
				applyFrameVisuals(false);
				writeScrollTop(target, scroller);
				if (crossingGate) {
					sectionGateRef.current = landSectionGate(sectionGateRef.current);
					if (!sectionPointerDownRef.current) scheduleGateDecay();
				}
				scheduleSectionStateSync();
				return;
			}
			const existing = sectionFlightRef.current;
			const retargeting = existing !== null;
			if (retargeting && existing) {
				if (existing.raf !== null) cancelAnimationFrame(existing.raf);
				existing.raf = null;
			}
			// One gesture, one momentum: seed the spring with the gesture's
			// velocity (or carry the live flight's velocity on retarget) so
			// the spring continues the motion instead of restarting it. A
			// position-triggered / settle flight starts from rest (velocity 0)
			// — explicit, never inherited from a previous flight's tracker.
			const carriedVelocity =
				initialVelocityPxS ?? (retargeting && existing ? existing.velocity : 0);
			if (!retargeting) {
				flightBaseRef.current = from;
				// Promote the stage before the first transformed frame so the
				// layer is ready at takeoff (dropped again at land/cancel).
				const stage = stageRef.current;
				if (stage) stage.style.willChange = "transform";
				flightSearchBarRef.current = scroller.querySelector<HTMLElement>(
					"[data-unified-search]",
				);
				flightStuckBandRef.current = scroller.querySelector<HTMLElement>(
					".speed-dial-stuck-band",
				);
			}
			sectionFlightTargetRef.current = target;
			// Takeoff: visual state rides data-* attributes on the frame, not a
			// React commit. Toolbar entrance, hero dim and grid entrance all key
			// off these attributes via CSS transitions on the compositor.
			if (twoSectionLayoutRef.current) {
				const inner = toolbarInnerRef.current;
				if (inner) {
					inner.style.opacity = "";
					inner.style.transform = "";
				}
			}
			flightDirectionRef.current = target > 0 ? "to-grid" : "to-hero";
			const spring = isFlickVelocity(carriedVelocity)
				? SPRING.sectionFlick
				: SPRING.section;
			const direction: SectionFlightDirection =
				target > 0 ? "to-grid" : "to-hero";
			const state: SectionFlightState =
				retargeting && existing
					? {
							...existing,
							direction,
							target,
							floor: existing.position,
							velocity: carriedVelocity,
							lastTime: performance.now(),
							raf: null,
							stopped: false,
							params: {
								stiffness: spring.stiffness,
								damping: spring.damping,
								mass: spring.mass,
							},
						}
					: {
							direction,
							target,
							position: from,
							floor: from,
							velocity: carriedVelocity,
							lastTime: performance.now(),
							raf: null,
							stopped: false,
							params: {
								stiffness: spring.stiffness,
								damping: spring.damping,
								mass: spring.mass,
							},
						};
			sectionFlightRef.current = state;
			/**
			 * Writes one presented offset. The scroller is overflow-locked, so
			 * its scrollTop stays at the flight base and the stage carries the
			 * travel as a composited translate; the compact stuck search (and
			 * its frost band) is fixed inside the stage's transformed containing
			 * block, so it is counter-translated by the presented offset to stay
			 * pinned to the viewport. Boundary flips ride the same offset — the
			 * same discrete flips the scroll observer makes natively, with no
			 * layout read, applied directly to the DOM (no React commit).
			 */
			const writeFrame = (value: number) => {
				const stageScrollTop =
					flightBaseRef.current ?? readScrollTop(scroller);
				applyVisualBoundariesAt(value);
				flightPresentedRef.current = value;
				const stage = stageRef.current;
				if (stage) {
					stage.style.transform = `translate3d(0, ${flightStageOffset({ stageScrollTop, presented: value })}px, 0)`;
				}
				// The compact stuck bar and its frost band are position:fixed
				// inside the stage's transformed containing block, so both
				// are counter-translated by the presented offset to stay
				// pinned to the viewport. The bar has NO entrance motion:
				// from the flip frame onward it sits at its lock exactly,
				// static like the folder pills below it.
				const stuckNow =
					searchStuckRef.current && stuckPresentationRef.current !== "none";
				// Desktop two-section: the parked bar rides up with the scroll
				// from the grid rest (pin capped at the threshold) until the
				// geometric swap point, then the compact segment takes over.
				// Mobile/tablet: pin is exactly the presented offset — the
				// bar sits static at its lock from the flip frame onward.
				const desktopPinCap =
					twoSectionLayoutRef.current && !twoSectionCompactRef.current
						? sectionBoundaryRef.current.grid
						: null;
				const pinValue =
					desktopPinCap !== null ? Math.min(value, desktopPinCap) : value;
				const pinned = stuckNow ? `translate3d(0, ${pinValue}px, 0)` : "";
				const bar = flightSearchBarRef.current;
				if (bar && bar.style.transform !== pinned) bar.style.transform = pinned;
				const band = flightStuckBandRef.current;
				if (band && band.style.transform !== pinned)
					band.style.transform = pinned;
			};
			const finishLanding = () => {
				// Land in one frame: the single source of truth (scrollTop)
				// takes the final offset in the same frame the stage drops
				// its transform, with the final visual attributes already in
				// place. React state syncs after this paint (idle/rAF), so
				// nothing re-renders on the landing frame.
				applyVisualBoundariesAt(target);
				clearFlightStage();
				writeScrollTop(target, scroller);
				if (sectionFlightRef.current === state) {
					sectionFlightRef.current = null;
					sectionFlightTargetRef.current = null;
					flightDirectionRef.current = null;
					// Landing spends the gesture: a stale hero origin here made
					// the observer's threshold invalidation (compact clamp
					// releasing the grid box) re-enter the capture fold at rest
					// and launch a zero-distance flight every gate decay.
					gestureOriginRef.current = landedGestureOrigin(state.direction);
					applyFrameVisuals(false);
					// The crossing landed: the spring stops writing, the
					// gate's pin takes over so this gesture's leftover
					// momentum can never move the grid's items.
					sectionGateRef.current = landSectionGate(sectionGateRef.current);
					syncGateLock();
					pinGatedScroll();
					if (sectionGateRef.current.shut && !sectionPointerDownRef.current)
						scheduleGateDecay();
					// Landing closes the gesture: leftover inertia must
					// not cancel the next gesture's intent count.
					wheelIntentRef.current = {
						sum: 0,
						startedAt: performance.now(),
					};
					scheduleSectionStateSync();
				}
			};
			// Takeoff presents the live offset itself — no clamp away from what
			// the native frame already painted (the old fling ceiling could pull
			// the presented offset BACKWARDS at takeoff when the remaining
			// distance was shorter than a fling tick).
			writeFrame(state.position);
			applyFrameVisuals(false);
			const tick = (now: number) => {
				const s = sectionFlightRef.current;
				if (!s || s !== state || s.stopped) return;
				s.raf = null;
				const base = flightBaseRef.current ?? s.position;
				const live = readScrollTop(scroller);
				const dir = s.target > 0 ? 1 : -1;
				const drift = live - base;
				if (drift !== 0) {
					const beyond = (live - s.target) * dir > 0;
					if (beyond) {
						// The native offset already passed the rest while the
						// lock was pending (desktop, where the scroll range is
						// not clamped): stop it at the landing and land — never
						// keep the flight pulling against a past-rest offset.
						flightBaseRef.current = s.target;
						writeScrollTop(s.target, scroller);
						s.position = s.target;
						s.floor = s.target;
						s.velocity = 0;
						writeFrame(s.target);
						finishLanding();
						return;
					}
					if (drift * dir > 0) {
						// The compositor fling advanced TOWARD the landing while
						// the overflow lock was still committing (a long frame).
						// Adopt the live offset as the new base + presented
						// position: the flight continues from what was actually
						// painted instead of rewinding it (the old pin painted a
						// single backwards jump of up to ~170px on device).
						const dtSec = Math.max(0.004, (now - s.lastTime) / 1000);
						const driftSpeed = Math.min(Math.abs(drift) / dtSec, 8000);
						flightBaseRef.current = live;
						if ((live - s.position) * dir > 0) {
							s.position = live;
							s.floor = live;
						}
						if (driftSpeed > Math.abs(s.velocity)) {
							s.velocity = dir * driftSpeed;
						}
					} else {
						// Drift away from the travel (residual momentum): pin
						// the scroller back to the frozen base.
						writeScrollTop(base, scroller);
					}
				}
				const dtMs = now - s.lastTime;
				s.lastTime = now;
				const stepped = stepSectionSpring(
					{ position: s.position, velocity: s.velocity },
					s.target,
					dtMs,
					s.params,
				);
				// Clamp to the landing edge and never paint backwards; the
				// floor also absorbs the underdamped dip past the landing.
				const clamped = clampMonotonePresented(
					stepped.position,
					s.target,
					s.floor,
				);
				s.position = clampPresented(clamped, s.target);
				s.floor = s.position;
				s.velocity = stepped.velocity;
				writeFrame(s.position);
				if (
					isSectionSpringSettled(
						{ position: s.position, velocity: s.velocity },
						s.target,
					)
				) {
					finishLanding();
					return;
				}
				s.raf = requestAnimationFrame(tick);
			};
			state.raf = requestAnimationFrame(tick);
			// Freeze native scroll for the whole flight: the scroller stays at
			// its takeoff offset until landing hands it back in one write.
			syncGateLock();
		},
		[
			applyFrameVisuals,
			applyVisualBoundariesAt,
			clearFlightStage,
			clearGateDecay,
			clearSectionStateSync,
			pinGatedScroll,
			reduceMotion,
			scheduleGateDecay,
			scheduleSectionStateSync,
			stopSectionFlight,
			syncGateLock,
		],
	);
	startSectionFlightRef.current = startSectionFlight;

	const rideToSection = useCallback(
		(target: SectionFlightTarget, velocityPxS?: number) => {
			if (target === "native") return;
			const offset = gridLayoutOffsetTop();
			if (offset === null) return;
			const threshold = gridSectionScrollTop({
				gridOffsetTop: offset,
				compact: twoSectionCompactRef.current,
			});
			const direction: SectionFlightDirection =
				target === "hero" ? "to-hero" : "to-grid";
			startSectionFlight(
				sectionFlightTarget(direction, threshold),
				velocityPxS,
				{
					crossing: true,
				},
			);
		},
		[gridLayoutOffsetTop, startSectionFlight],
	);
	// Compact two-section only: the gate lock is a no-op elsewhere. If the
	// layout or breakpoint turns the gate off mid-crossing, release it so
	// the scroller can never stay locked.
	useEffect(() => {
		if (twoSectionCompact) return;
		exitReturnClamp();
		sectionGateRef.current = openSectionGate();
		clearGateDecay();
		syncGateLock();
	}, [twoSectionCompact, clearGateDecay, exitReturnClamp, syncGateLock]);
	useEffect(
		() => () => {
			clearGateDecay();
			clearSectionStateSync();
			clearFlightStage();
			const scroller = speedDialScrollRef.current;
			if (scroller && scroller.style.overflowY === "hidden") {
				scroller.style.overflowY = "";
			}
		},
		[clearFlightStage, clearGateDecay, clearSectionStateSync],
	);
	/** Toolbar inner layer: scroll-linked hint writes land here (refs only). */
	const toolbarInnerRef = useRef<HTMLDivElement>(null);
	const searchAnchorRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const scrollContainer = speedDialScrollRef.current;
		if (!scrollContainer) return;
		scrollContainer.addEventListener(
			"pointerdown",
			handleSpeedDialBackgroundPointer,
		);
		return () =>
			scrollContainer.removeEventListener(
				"pointerdown",
				handleSpeedDialBackgroundPointer,
			);
	}, [handleSpeedDialBackgroundPointer]);

	// Continuous folder pager: sideways touch drags move the grids with the
	// finger and snap on release (see hooks/use-folder-pager). Touch-only
	// (mouse drags are DnD), compact + tablet viewports, never while
	// Settings is open or an HTML5 drag is live. Commits are instant page
	// swaps — the slide already happened under the finger.
	const folderPagerTrackRef = useRef<HTMLDivElement>(null);
	const handlePagerCommit = useCallback(
		(id: string) => handleSelectFolder(id, { instant: true }),
		[handleSelectFolder],
	);
	const {
		side: pagerSide,
		preloaded: pagerPreloaded,
		deferSide: pagerDeferSide,
	} = useFolderPager({
		scrollRef: speedDialScrollRef,
		trackRef: folderPagerTrackRef,
		rootIds: orderedRootIds,
		activeRootId,
		enabled: !restMode,
		onCommit: handlePagerCommit,
		// Mid-drag pill override lives in pager-display-store (written by
		// this stable setter, read by NavigationToolbar): crossing the
		// snap threshold re-renders the lane only, never this tree. The
		// store commits the real folder at settle.
		onDisplayChange: setPagerDisplayRootId,
	});
	// Constant navigation identity for neighbour slides: commits change
	// the real navigation object, and neighbours must memo-skip that render.
	const pagerStableNavigation = useMemo<NavigationState>(
		() => ({ direction: "forward", kind: "root", instant: true }),
		[],
	);
	// Folders that have been current once keep their media undeferred
	// forever: re-deferring the old current slide at commit re-rendered
	// its whole card subtree for no benefit (decodes already done).
	const mediaUndeferredRef = useRef<Set<string>>(new Set());
	useEffect(() => {
		mediaUndeferredRef.current.add(activeFolderId);
	}, [activeFolderId]);
	const showPagerPrevious =
		pagerPreviousView !== null &&
		(pagerPreloaded || pagerSide === "previous") &&
		pagerDeferSide !== "previous";
	const showPagerNext =
		pagerNextView !== null &&
		(pagerPreloaded || pagerSide === "next") &&
		pagerDeferSide !== "next";

	useEffect(() => {
		if (restMode) {
			return;
		}
		const scrollContainer = speedDialScrollRef.current;
		const toolbarElement = appToolbarRef.current;
		if (!scrollContainer || !toolbarElement) return;

		const lockTopPx = searchStuckLockTopPx(stuckPresentation);
		const stuckEnabled = stuckPresentation !== "none";
		const desktopTwoSection = twoSectionLayout && !twoSectionCompact;
		let frame = 0;
		// The toolbar height is fixed chrome (h-14); measuring its bottom on
		// every scroll frame forced a layout read per frame for a value that
		// only changes on resize. Cache it and refresh on resize only.
		let toolbarBottom = toolbarElement.getBoundingClientRect().bottom;
		// Every boundary is monotone in scrollTop, so its threshold only
		// moves when the LAYOUT moves — never while scrolling. Measure once
		// and re-measure only when a resize or a ResizeObserver on the
		// scroller/content says the boxes changed. The old ±160px band still
		// re-read the anchor's rect on every scroll frame across the whole
		// flight range, and that forced layout was the single largest cost
		// of touch scrolling (765ms of getBoundingClientRect in a 1s window
		// on tablet at 4x CPU).
		let layoutDirty = true;
		let stuckScrollTop: number | null = null;
		let compactScrollTop: number | null = null;
		let gridThreshold: number | null = null;
		const applyBoundaries = (
			nextCompactSearch: boolean,
			nextSearchStuck: boolean,
		) => {
			const nextCompactChanged = compactSearchRef.current !== nextCompactSearch;
			const nextStuckChanged = searchStuckRef.current !== nextSearchStuck;
			if (!nextCompactChanged && !nextStuckChanged) return;
			if (nextCompactChanged) compactSearchRef.current = nextCompactSearch;
			if (nextStuckChanged) searchStuckRef.current = nextSearchStuck;
			const flying = sectionFlightActiveNow();
			const gestureActive = sectionPointerDownRef.current;
			applyFrameVisuals(!flying && !gestureActive);
			if (flying || gestureActive) return;
			setSectionBoundaryState({
				compactSearch: compactSearchRef.current,
				searchStuck: searchStuckRef.current,
				gridSectionActive: gridSectionActiveRef.current,
			});
		};
		// While a flight presents a transformed offset the scroller stays
		// frozen at the flight base; the visual scroll offset is the
		// presented value, and the anchor rect already includes the stage
		// transform — threshold math must use the same offset.
		const visualScrollTop = () =>
			flightPresentedRef.current ?? readScrollTop(scrollContainer);
		const measureBoundaries = () => {
			const y = visualScrollTop();
			layoutDirty = false;
			if (desktopTwoSection) {
				const gridOffset = gridLayoutOffsetTop();
				gridThreshold =
					gridOffset === null
						? null
						: gridSectionScrollTop({ gridOffsetTop: gridOffset });
			}
			// While stuck, the bar's rect is its FIXED position — it no
			// longer encodes the natural lock point. Recomputing the stuck
			// threshold from it would move the threshold to the current
			// offset (the scroll-linked glide would jump backwards) and
			// the rect read itself forces a layout in the flip's own frame
			// (measured 50-90ms hitch on device at the flip). Keep the
			// cached thresholds until the bar unsticks and remeasures
			// naturally; a resize while stuck keeps the pre-resize
			// threshold until then (self-heals on unstick).
			if (
				searchStuckRef.current &&
				stuckScrollTop !== null &&
				compactScrollTop !== null
			) {
				sectionBoundaryRef.current.stuck = stuckEnabled ? stuckScrollTop : null;
				sectionBoundaryRef.current.compact = compactScrollTop;
				applyBoundaries(
					y >= compactScrollTop,
					stuckEnabled && y >= stuckScrollTop,
				);
				return;
			}
			const searchAnchor = searchAnchorRef.current;
			const searchRect = searchAnchor?.getBoundingClientRect();
			if (!searchRect || searchRect.height === 0) {
				stuckScrollTop = null;
				compactScrollTop = null;
				gridThreshold = null;
				sectionBoundaryRef.current.stuck = null;
				sectionBoundaryRef.current.compact = null;
				applyBoundaries(
					Boolean(searchRect && searchRect.bottom <= toolbarBottom),
					false,
				);
				return;
			}
			stuckScrollTop = y + searchRect.top - lockTopPx;
			compactScrollTop =
				desktopTwoSection && gridThreshold !== null
					? desktopSearchHandoffScrollTop(gridThreshold)
					: y + searchRect.bottom - toolbarBottom;
			// Published for the section flight, which flips the same
			// boundaries from its presented offset with no layout read.
			sectionBoundaryRef.current.stuck = stuckEnabled ? stuckScrollTop : null;
			sectionBoundaryRef.current.compact = compactScrollTop;
			const nextCompact = desktopTwoSection
				? gridThreshold !== null && y >= desktopSearchHandoffScrollTop(gridThreshold)
				: searchRect.bottom <= toolbarBottom;
			applyBoundaries(
				nextCompact,
				stuckEnabled &&
					isSearchStuck({
						enabled: true,
						anchorTop: searchRect.top,
						anchorHeight: searchRect.height,
						lockTopPx,
					}),
			);
		};
		// Desktop parked-search exit: from the grid rest the fixed bar rides
		// up with the scroll (translateY by the overshoot past the rest)
		// until its bottom meets the toolbar bottom at the handoff point,
		// where the compact segment takes over (parked bar hidden by CSS).
		// Same geometric point on the way back. Never touches the bar in
		// compact/classic modes (their pin is the flight's or plain CSS).
		let desktopBarEl: HTMLElement | null = null;
		let desktopBarTy = "";
		const writeDesktopSearchExit = (y: number) => {
			if (!desktopTwoSection) {
				if (desktopBarEl && desktopBarEl.style.transform) {
					desktopBarEl.style.transform = "";
					desktopBarTy = "";
				}
				return;
			}
			if (gridThreshold === null) return;
			if (!desktopBarEl || !desktopBarEl.isConnected) {
				desktopBarEl = scrollContainer.querySelector<HTMLElement>(
					"[data-unified-search]",
				);
				desktopBarTy = desktopBarEl?.style.transform ?? "";
			}
			if (!desktopBarEl) return;
			const exit = Math.min(
				SECTION_DESKTOP_SEARCH_EXIT_PX,
				Math.max(0, y - gridThreshold),
			);
			const ty = exit <= 0 ? "" : `translate3d(0, ${-exit}px, 0)`;
			if (desktopBarTy !== ty) {
				desktopBarTy = ty;
				desktopBarEl.style.transform = ty;
			}
		};
		const syncScrollBoundaries = () => {
			frame = 0;
			// The flight owns the boundaries directly while it presents.
			if (sectionFlightActiveNow()) return;
			// Disabled search has no laid-out anchor to measure; both stuck
			// computations are false by definition without it.
			if (!searchEnabled) {
				sectionBoundaryRef.current.stuck = null;
				sectionBoundaryRef.current.compact = null;
				applyBoundaries(false, false);
				writeDesktopSearchExit(visualScrollTop());
				return;
			}
			if (layoutDirty || stuckScrollTop === null || compactScrollTop === null) {
				measureBoundaries();
				writeDesktopSearchExit(visualScrollTop());
				return;
			}
			const y = visualScrollTop();
			applyBoundaries(
				y >= compactScrollTop,
				stuckEnabled && y >= stuckScrollTop,
			);
			writeDesktopSearchExit(y);
		};

		const onScroll = () => {
			// Synchronous exit write: the rAF sync below runs after this
			// frame paints, so writing only there lags the compositor scroll
			// 1-3 syncs behind (desktop parked-search exit). Scroll events
			// dispatch before paint, so writing here lands first.
			// Flight-owned frames skip: the flight owns the transforms.
			if (!sectionFlightActiveNow()) {
				const yNow = visualScrollTop();
				writeDesktopSearchExit(yNow);
			}
			if (frame !== 0) return;
			frame = requestAnimationFrame(syncScrollBoundaries);
		};
		const invalidate = () => {
			layoutDirty = true;
			onScroll();
		};

		const onResize = () => {
			toolbarBottom = toolbarElement.getBoundingClientRect().bottom;
			stuckScrollTop = null;
			compactScrollTop = null;
			gridThreshold = null;
			invalidate();
		};
		const resizeObserver = new ResizeObserver(invalidate);
		resizeObserver.observe(scrollContainer);
		const content = scrollContainer.firstElementChild;
		if (content) resizeObserver.observe(content);

		syncScrollBoundaries();
		scrollContainer.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onResize);
		return () => {
			scrollContainer.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onResize);
			resizeObserver.disconnect();
			sectionBoundaryRef.current.stuck = null;
			sectionBoundaryRef.current.compact = null;
			if (frame !== 0) cancelAnimationFrame(frame);
		};
	}, [
		restMode,
		searchEnabled,
		twoSectionLayout,
		twoSectionCompact,
		stuckPresentation,
		gridLayoutOffsetTop,
		applyFrameVisuals,
		sectionFlightActiveNow,
	]);

	// Two-section boundary: the grid section counts as reached once its top
	// crosses the app toolbar's bottom edge. Same house pattern as the
	// search boundaries above — a cached threshold re-measured only inside
	// a band around it (never a layout read per scroll frame), and React
	// state changes only on the discrete flip, never per frame.
	useEffect(() => {
		if (!twoSectionLayout || restMode) {
			if (gridSectionActiveRef.current) {
				gridSectionActiveRef.current = false;
				setSectionBoundaryState({ gridSectionActive: false });
			}
			applyFrameVisuals(true);
			return;
		}
		const scroller = speedDialScrollRef.current;
		const grid = gridSectionRef.current;
		if (!scroller || !grid) return;

		let frame = 0;
		let gridThreshold: number | null = null;
		let thresholdDirty = true;
		// Momentum velocity for the one-gesture flight decision: delta
		// between rAF syncs, refs only — never state, never a layout read.
		let lastY = readScrollTop(scroller);
		/** Previous sync ran mid-flight (velocity baseline reset on landing). */
		let wasFlying = false;
		/** Windowed (y,t) samples for cadence-independent velocity. */
		const velSamples: Array<{ y: number; t: number }> = [];
		let settleTimer: ReturnType<typeof setTimeout> | null = null;
		let lastSignificantAt = 0;
		let lastSignificantModality: "touch" | "wheel" | "keyboard" | "none" =
			"none";
		// The grid's layout offset only moves when the layout does (folder
		// switch, resize, widget change), never while scrolling — so the
		// threshold is cached and invalidated by a ResizeObserver instead of
		// being re-measured inside a scroll band on every frame.
		const measureThreshold = () => {
			thresholdDirty = false;
			const offset = gridLayoutOffsetTop();
			if (offset === null) return gridThreshold ?? Number.POSITIVE_INFINITY;
			gridThreshold = gridSectionScrollTop({
				gridOffsetTop: offset,
				compact: twoSectionCompactRef.current,
			});
			sectionBoundaryRef.current.grid = gridThreshold;
			return gridThreshold;
		};
		const ensureThreshold = () => {
			if (thresholdDirty || gridThreshold === null) measureThreshold();
			return gridThreshold as number;
		};
		// Settle debounce: armed by the last significant motion AND by
		// contact release (a dead gesture may fire no further scroll
		// events for either path to ride on).
		const scheduleSettleCheck = () => {
			if (settleTimer !== null) clearTimeout(settleTimer);
			settleTimer = setTimeout(() => {
				settleTimer = null;
				if (
					sectionFlightRef.current !== null ||
					sectionPointerDownRef.current ||
					performance.now() - lastSignificantAt <= 180 ||
					(lastSignificantModality !== "touch" &&
						lastSignificantModality !== "wheel")
				)
					return;
				const rest = decideSnapRest({
					scrollTop: readScrollTop(scroller),
					gridThreshold: measureThreshold(),
					gestureOrigin: gestureOriginRef.current,
				});
				if (rest !== "native") rideToSection(rest);
			}, 220);
		};
		const onContactRelease = () => {
			scheduleSettleCheck();
			if (returnClampRef.current > 0) scheduleReturnClampExit();
			if (!sectionFlightActiveNow()) scheduleSectionStateSync();
		};
		// A clamped deep gesture that parks in the grid content leaves the
		// physical return boundary active only while the scroll is moving;
		// once the compositor reports the scroll ended (or the idle fallback
		// fires), restore normal coordinates at the identical pixels.
		const onClampScrollEnd = () => {
			if (!returnClampRef.current) return;
			if (sectionPointerDownRef.current) return;
			if (gateEnabledRef.current && sectionGateRef.current.shut) return;
			exitReturnClamp();
		};
		const syncGridSection = () => {
			frame = 0;
			// Gesture gate: while shut (the crossing that landed), this
			// gesture's remaining deltas are pinned at the landing, so the
			// grid's own offset stays exactly 0 until a new gesture. Write
			// first and continue: the boundary below must read the pinned
			// position, or the pin would look like reversed momentum.
			const gatePin = gateScrollPin(
				sectionGateRef.current,
				readScrollTop(scroller),
			);
			if (gatePin !== null) {
				writeScrollTop(gatePin, scroller);
				lastY = gatePin;
				gateMotionAtRef.current = performance.now();
				if (!sectionGateRef.current.flying && !sectionPointerDownRef.current)
					scheduleGateDecay();
			}
			const y = flightPresentedRef.current ?? readScrollTop(scroller);
			const now = performance.now();
			// Windowed velocity (~90ms of presented/scroll deltas): the old
			// single-frame dy/dt with a 120px teleport guard zeroed the
			// velocity exactly on the strongest flicks (at 60Hz a
			// 7200px/s finger moves >120px/frame), blinding the crossing
			// lead and the momentum decision while the native fling
			// painted deep past the landing (device-measured). A windowed
			// delta is cadence-independent; wheel notches never reach
			// these decisions (touch-modality gated below).
			velSamples.push({ y, t: now });
			while (velSamples.length > 1 && now - velSamples[0].t > 90)
				velSamples.shift();
			let velocityPxS = 0;
			if (velSamples.length > 1) {
				const spanMs = now - velSamples[0].t;
				if (spanMs > 0)
					velocityPxS = ((y - velSamples[0].y) / spanMs) * 1000;
			}
			velocityPxS = Math.max(-8000, Math.min(8000, velocityPxS));
			const prevY = lastY;
			lastY = y;
			if (thresholdDirty || gridThreshold === null) measureThreshold();
			const threshold = ensureThreshold();
			const next = y + SECTION_GRID_BOUNDARY_TOLERANCE_PX >= threshold;
			const flying = sectionFlightActiveNow();
			// The sync right after a flight ends must not read the landing
			// write (or the cancel handoff) as momentum: that dy is our own
			// discontinuity, and on device it misread as a reverse fling
			// and retargeted the just-landed flight for a frame.
			if (wasFlying && !flying) {
				velocityPxS = 0;
				velSamples.length = 0;
			}
			wasFlying = flying;
			if (gridSectionActiveRef.current !== next) {
				gridSectionActiveRef.current = next;
				const gestureActive = sectionPointerDownRef.current;
				applyFrameVisuals(!flying && !gestureActive);
				if (!flying && !gestureActive) {
					setSectionBoundaryState({ gridSectionActive: next });
				}
			}
			// A live flight owns the travel: no gesture decisions ride the
			// presented offset (a retarget is the wheel/pointer handler's job).
			if (flying) return;
			// Native carry landing (compact velocity handedness): a strong
			// hero-born flick reaches the clamp edge at the rest, and a
			// strong rest/zone-born flick reaches scrollTop 0, with zero JS
			// interception in between. Close the gesture gate AT the rest —
			// no spring, no travel write — so the clamp stays engaged and
			// this spent gesture's leftover momentum dies at the edge
			// instead of expanding into the items on clamp release.
			if (
				gateEnabledRef.current &&
				sectionFlightRef.current === null &&
				!sectionGateRef.current.shut
			) {
				const origin = gestureOriginRef.current;
				const nativeToGrid =
					origin === "hero" &&
					next &&
					velocityPxS > 0 &&
					isNativeMomentumVelocity(velocityPxS);
				const nativeToHero =
					(origin === "grid-rest" || origin === "top-zone") &&
					y <= SECTION_GRID_BOUNDARY_TOLERANCE_PX &&
					velocityPxS < 0 &&
					isNativeMomentumVelocity(velocityPxS);
				if (nativeToGrid || nativeToHero) {
					sectionGateRef.current = closeSectionGate({
						landing: nativeToGrid ? threshold : 0,
						direction: nativeToGrid ? "to-grid" : "to-hero",
						flying: false,
						contactActive: sectionPointerDownRef.current,
					});
					gestureOriginRef.current = landedGestureOrigin(
						nativeToGrid ? "to-grid" : "to-hero",
					);
					syncGateLock();
					if (!sectionPointerDownRef.current) scheduleGateDecay();
				}
			}
			// Deep-return fold (sync twin of the scroll-event fold): a
			// deep-born touch stream that is past the rest by the time
			// this sync runs is folded back onto it synchronously and
			// its gate closes/locks there — no spring, no takeover. The
			// fold runs on the first frame the offset is observed past
			// the rest. Touch streams only; the window is the gesture,
			// not a 600ms recency (a fling tail can outlive it).
			// Rework 13: a deep gesture runs inside the return-clamp
			// window, whose native minimum IS the grid rest, so arrival
			// is the offset reaching the rest from above (never below).
			if (
				gateEnabledRef.current &&
				!sectionGateRef.current.shut &&
				gestureOriginRef.current === "deep" &&
				(y < threshold - SECTION_GRID_BOUNDARY_TOLERANCE_PX ||
					(returnClampRef.current > 0 &&
						y <= threshold + SECTION_GRID_BOUNDARY_TOLERANCE_PX))
			) {
				const touchStream =
					sectionPointerDownRef.current ||
					inputModalityRef.current.kind === "touch";
				if (touchStream) {
					writeScrollTop(threshold, scroller);
					sectionGateRef.current = closeSectionGate({
						landing: threshold,
						direction: "to-grid",
						flying: false,
						contactActive: sectionPointerDownRef.current,
					});
					gestureOriginRef.current = landedGestureOrigin("to-grid");
					syncGateLock();
					if (!sectionPointerDownRef.current) scheduleGateDecay();
					return;
				}
			}
			// Momentum crossing the decision line: the spring completes the
			// remaining distance to the landing in this same gesture. Our
			// own flight writes are excluded by the flightActive gate.
			const modality = inputModalityRef.current;
			// A held pointer is current touch by definition — the 600ms
			// recency window would otherwise expire mid-drag and disarm
			// the settle decision before the finger even lifts.
			const recentModality = sectionPointerDownRef.current
				? "touch"
				: now - modality.at <= 600
					? modality.kind
					: "none";
			const direction = decideBoundaryFlight({
				prevScrollTop: prevY,
				scrollTop: y,
				velocityPxS,
				gridThreshold: threshold,
				pointerDown: sectionPointerDownRef.current,
				modality: recentModality,
				flightActive: sectionFlightRef.current !== null,
				gestureOrigin: gestureOriginRef.current,
				gateShut:
					gateEnabledRef.current && sectionGateRef.current.shut,
				nativeCarry: gateEnabledRef.current,
			});
			// Crossing/lead decisions while the finger is down read the
			// touchmove-sampled velocity (panel cadence, immune to frame
			// clumping); after release the windowed scroll velocity rules.
			const leadVelocity = sectionPointerDownRef.current
				? touchVelocityRef.current
				: velocityPxS;
			if (direction !== "native") rideToSection(direction, velocityPxS);
			else {
				// No flight chosen: the gate still owes this gesture the
				// crossing if it carried the page into the grid. Past the
				// corridor that is a fold-back, so its inertia is dropped
				// instead of being seeded into the landing.
				const crossing = gateEnabledRef.current
					? decideGateCrossing({
							gate: sectionGateRef.current,
							scrollTop: y,
							gridThreshold: threshold,
							gestureOrigin: gestureOriginRef.current,
						})
					: "native";
				if (crossing === "capture-grid") rideToSection(crossing);
				else if (crossing !== "native") rideToSection(crossing, leadVelocity);
				else if (gateEnabledRef.current) {
					// Predictive lead: launch while the compositor offset is
					// still short of the landing, so no painted frame ever
					// passes it (the at-landing fold above runs behind the
					// compositor paint on touch/momentum scrolls). Native-
					// speed flicks are excluded: the clamp edge lands them.
					// Deep-born returns are NEVER spring-intercepted: they
					// stop at the rest with the synchronous fold + lock
					// (rework 12 — a JS spring presenting via scrollTop while
					// the compositor fling is still alive painted a visible
					// up/down wobble at arrival on real-finger flings).
					const lead = decideLeadCrossing({
						gate: sectionGateRef.current,
						scrollTop: y,
						gridThreshold: threshold,
						velocityPxS: leadVelocity,
						gestureOrigin: gestureOriginRef.current,
						nativeCarry: true,
					});
					if (lead !== "native") rideToSection(lead, leadVelocity);
				}
			}
			// Continuous hint during the gesture (second half of the hero
			// travel only): the toolbar starts materializing toward the
			// finger before takeoff. Direct style write on the inner ref —
			// no state — and the flight's entrance springs take over from
			// this exact presentation value at takeoff.
			//
			// Hero side only. The old grid-side branch wrote a competing
			// opacity while the entrance spring was already animating the
			// same element, so the badges were pulled two ways mid-handoff
			// (a real phone showed a ~130px lane swing). Once the grid owns
			// the section the spring is the only writer, and the takeover
			// below clears the inline value it inherits.
			if (
				sectionFlightRef.current === null &&
				!gateEnabledRef.current &&
				!gridSectionActiveRef.current &&
				(sectionPointerDownRef.current ||
					recentModality === "touch" ||
					recentModality === "wheel")
			) {
				const hintEl = toolbarInnerRef.current;
				if (hintEl) {
					const mid = threshold / 2;
					const span = Math.max(1, threshold - mid);
					const progress = Math.min(1, Math.max(0, (y - mid) / span));
					hintEl.style.opacity = String(progress * 0.5);
				}
			}
			// Weak gesture that died between sections: never strand the
			// page mid-hero. Once pointer/wheel motion has been still for
			// a beat, spring to the nearest rest (hero top or grid landing).
			// Keyboard/focus scrolls never qualify (modality gate). The
			// stillness check needs a timer: a dead gesture fires no more
			// scroll events for the sync to ride on.
			if (Math.abs(velocityPxS) > 60) {
				lastSignificantAt = now;
				lastSignificantModality = recentModality;
				lastMotionAtRef.current = now;
				scheduleSettleCheck();
			}
		};
		const onScroll = () => {
			// The spring owns the travel while a flight is presenting: never
			// fold, retarget or re-classify from the frozen scroller base.
			if (sectionFlightRef.current !== null) {
				if (frame !== 0) return;
				frame = requestAnimationFrame(syncGridSection);
				return;
			}
			// Synchronous gate guard (compact two-section): the scroll event runs
			// before paint, so a hero-born gesture that just crossed the landing
			// is folded back and handed to the spring HERE — no painted frame
			// ever shows the grid's items scrolled, not even one pixel.
			if (gateEnabledRef.current) {
				if (sectionGateRef.current.shut) {
					// Spent gesture still streaming: pin any drift (including the spring
					// flight's overshoot) synchronously before the next frame paints.
					pinGatedScroll();
				} else if (gestureOriginRef.current === "hero") {
					// Cached threshold only: measuring here (offsetTop read) forced
					// a style/layout pass inside the scroll event when the
					// ResizeObserver had invalidated it. The rAF observer below
					// re-measures out of the event; the synchronous fold still
					// runs on every normal frame once the cache is warm.
					const limit = sectionBoundaryRef.current.grid;
					const yNow = readScrollTop(scroller);
					if (
						limit !== null &&
						yNow + SECTION_GRID_BOUNDARY_TOLERANCE_PX >= limit
					) {
						if (yNow > limit) writeScrollTop(limit, scroller);
						// Native carry: a strong flick stops at the clamp
						// edge itself; the rAF sync closes the landing gate
						// there. Launching the spring here is exactly the
						// mid-traversal takeover the handedness avoids.
						if (!isNativeMomentumVelocity(touchVelocityRef.current)) {
							rideToSection("grid", 0);
						}
					}
				} else if (gestureOriginRef.current === "deep") {
					// Mirror fold (return to the grid rest): a deep-born
					// touch stream that reaches the rest is stopped AT it
					// synchronously here (scroll event runs before paint),
					// and the gate closes + locks there — the same momentum
					// stream never crosses to the hero (quick links stay
					// hidden); a fresh gesture from the rest crosses
					// normally. No spring: the finger/momentum runs 1:1
					// until the edge and stops there.
					// The touch modality does NOT expire here: a fling's
					// tail can reach the rest more than 600ms after the
					// last finger move, and it is still the same action —
					// only a different modality or a new gesture takes
					// over the stream.
					// Rework 13: a deep gesture runs inside the return-clamp
					// window, whose native minimum IS the grid rest, so the
					// offset arrives at the rest from above and never below.
					const touchStream =
						sectionPointerDownRef.current ||
						inputModalityRef.current.kind === "touch";
					const limit = sectionBoundaryRef.current.grid;
					const yNow = readScrollTop(scroller);
					const reachedRest =
						limit !== null &&
						(yNow < limit - SECTION_GRID_BOUNDARY_TOLERANCE_PX ||
							(returnClampRef.current > 0 &&
								yNow <= limit + SECTION_GRID_BOUNDARY_TOLERANCE_PX));
					if (touchStream && limit !== null && reachedRest) {
						writeScrollTop(limit, scroller);
						sectionGateRef.current = closeSectionGate({
							landing: limit,
							direction: "to-grid",
							flying: false,
							contactActive: sectionPointerDownRef.current,
						});
						gestureOriginRef.current =
							landedGestureOrigin("to-grid");
						syncGateLock();
						if (!sectionPointerDownRef.current) scheduleGateDecay();
					}
				}
			}
			if (returnClampRef.current > 0) scheduleReturnClampExit();
			if (frame !== 0) return;
			frame = requestAnimationFrame(syncGridSection);
		};
		const invalidateThreshold = () => {
			thresholdDirty = true;
			onScroll();
		};
		const onResize = () => {
			exitReturnClamp();
			thresholdDirty = true;
			gridThreshold = null;
			onScroll();
		};
		const resizeObserver = new ResizeObserver(invalidateThreshold);
		resizeObserver.observe(grid);
		const hero = scroller.querySelector('[data-home-section="hero"]');
		if (hero) resizeObserver.observe(hero);
		if (scroller.firstElementChild) {
			resizeObserver.observe(scroller.firstElementChild);
		}

		syncGridSection();
		scroller.addEventListener("scroll", onScroll, { passive: true });
		scroller.addEventListener("scrollend", onClampScrollEnd, { passive: true });
		window.addEventListener("resize", onResize);
		window.addEventListener("pointerup", onContactRelease);
		window.addEventListener("touchend", onContactRelease, { passive: true });
		return () => {
			scroller.removeEventListener("scroll", onScroll);
			scroller.removeEventListener("scrollend", onClampScrollEnd);
			window.removeEventListener("resize", onResize);
			window.removeEventListener("pointerup", onContactRelease);
			window.removeEventListener("touchend", onContactRelease);
			resizeObserver.disconnect();
			sectionBoundaryRef.current.grid = null;
			if (frame !== 0) cancelAnimationFrame(frame);
			if (settleTimer !== null) clearTimeout(settleTimer);
		};
	}, [
		twoSectionLayout,
		twoSectionCompact,
		restMode,
		gridLayoutOffsetTop,
		rideToSection,
		applyFrameVisuals,
		sectionFlightActiveNow,
		scheduleSectionStateSync,
		scheduleGateDecay,
		syncGateLock,
		readScrollTop,
		writeScrollTop,
		exitReturnClamp,
		scheduleReturnClampExit,
	]);

	/**
	 * Park the page on the grid section (Q3 obs): a folder chosen from the
	 * navbar lands in the grid it just changed, never back on the hero.
	 * Same spring flight as a gesture crossing — interruptible by the next
	 * pointer grab, instant under reduced motion.
	 */
	const scrollToGridSection = useCallback(() => {
		if (!twoSectionLayout) return;
		const gridOffsetTop = gridLayoutOffsetTop();
		if (gridOffsetTop === null) return;
		startSectionFlight(
			gridSectionScrollTop({
				gridOffsetTop,
				compact: twoSectionCompactRef.current,
			}),
		);
	}, [twoSectionLayout, gridLayoutOffsetTop, startSectionFlight]);

	// Gesture intent for one-gesture section flights. Native scroll is
	// never prevented except while a flight owns the scroller: wheel
	// inertia toward the landing is swallowed (the spring is already
	// taking it there), a deliberate reverse burst retargets the spring,
	// and a fresh pointer grab cancels in place. Keyboard keeps native
	// PageUp/PageDown — one press already travels ~a viewport.
	const settingsPhase = useSettingsMotionStore((state) => state.phase);
	useEffect(() => {
		if (!twoSectionLayout || restMode) {
			cancelSectionFlight();
			return;
		}
		if (settingsPhase === "opening" || settingsPhase === "open") {
			cancelSectionFlight();
			return;
		}
		const scroller = speedDialScrollRef.current;
		if (!scroller) return;

		const thresholdNow = () => {
			const cached = sectionBoundaryRef.current.grid;
			if (cached !== null) return cached;
			const offset = gridLayoutOffsetTop();
			return offset === null
				? null
				: gridSectionScrollTop({
						gridOffsetTop: offset,
						compact: twoSectionCompactRef.current,
					});
		};

		const onWheel = (event: WheelEvent) => {
			if (returnClampRef.current > 0) exitReturnClamp();
			const now = performance.now();
			inputModalityRef.current = { kind: "wheel", at: now };
			// Gesture-stream restart (a real quiet gap in the event stream,
			// not just an accumulator expiry): classify where THIS stream
			// started. The tail of a captured deep gesture keeps its deep
			// origin — no refire until the stream actually goes quiet.
			const restarting =
				now - lastMotionAtRef.current > SECTION_WHEEL_WINDOW_MS;
			if (restarting) {
				classifyGestureNow();
				// Wheel has no contact to announce a new gesture, so the
				// gate reopens on the first event of a genuinely fresh
				// stream — never mid-flight, never mid-tell of the last one.
				if (
					shouldOpenGateForWheel({
						gate: sectionGateRef.current,
						quietMs: now - lastMotionAtRef.current,
					})
				) {
					sectionGateRef.current = openSectionGate();
					clearGateDecay();
					syncGateLock();
				}
			}
			lastMotionAtRef.current = now;
			const deltaPx = wheelDeltaPx({
				deltaY: event.deltaY,
				deltaMode: event.deltaMode,
				viewportHeightPx: scroller.clientHeight,
			});
			if (sectionFlightRef.current !== null) {
				// The street is closed while the spring drives: inertia
				// toward the landing must not fight the writes. A reverse
				// burst reopens it the other way — the same spring retargets
				// with its velocity, no jump, no second gesture wasted.
				event.preventDefault();
				const acc = nextWheelAccumulation(wheelIntentRef.current, deltaPx, now);
				wheelIntentRef.current = acc;
				const target = sectionFlightTargetRef.current;
				if (target !== null) {
					// Direction comes from the flight's own target (hero is
					// 0), not the live offset: a burst arriving the instant
					// the spring parks has scrollTop == target and a
					// position-based check would swallow the reversal.
					const headingToGrid = target > 0;
					// A deep-born stream's tail never retargets a capture
					// flight home — only a gesture born at the rest may.
					const reversed =
						gestureOriginRef.current !== "deep" &&
						(headingToGrid
							? acc.sum <= -SECTION_WHEEL_INTENT_PX
							: acc.sum >= SECTION_WHEEL_INTENT_PX);
					if (reversed) {
						wheelIntentRef.current = { sum: 0, startedAt: now };
						rideToSection(headingToGrid ? "hero" : "grid");
					}
				}
				return;
			}
			// Same wheel stream, after the crossing landed: its remaining
			// deltas belong to the spent gesture and are swallowed until the
			// stream goes quiet and shouldOpenGateForWheel reopens it.
			if (gateEnabledRef.current && sectionGateRef.current.shut) {
				event.preventDefault();
				gateMotionAtRef.current = now;
				return;
			}
			const acc = nextWheelAccumulation(wheelIntentRef.current, deltaPx, now);
			wheelIntentRef.current = acc;
			const threshold = thresholdNow();
			if (threshold === null) return;
			const y = readScrollTop(scroller);
			const burstVelocity = Math.max(
				-2400,
				Math.min(2400, acc.sum / (SECTION_WHEEL_WINDOW_MS / 1000)),
			);
			if (acc.sum >= SECTION_WHEEL_INTENT_PX && y < threshold) {
				wheelIntentRef.current = { sum: 0, startedAt: now };
				// The flight owns the scroller from this event on: without
				// preventing the default, the same notch natively scrolls the
				// frozen-base scroller by 120px underneath the stage transform
				// and the landing snaps back by that leftover.
				event.preventDefault();
				rideToSection("grid", burstVelocity);
			} else if (acc.sum <= -SECTION_WHEEL_INTENT_PX) {
				if (gestureOriginRef.current === "deep") {
					// Corridor capture: only inside landing+depth does the
					// burst park at the grid rest; deeper than that the
					// wheel just rolls natively, notch by notch.
					if (y <= threshold + SECTION_CORRIDOR_DEPTH_PX) {
						wheelIntentRef.current = { sum: 0, startedAt: now };
						event.preventDefault();
						rideToSection("capture-grid", burstVelocity);
					}
				} else if (y <= threshold + SECTION_REVERSE_ZONE_PX) {
					wheelIntentRef.current = { sum: 0, startedAt: now };
					event.preventDefault();
					rideToSection("hero", burstVelocity);
				}
			}
		};

		const onPointerDown = () => {
			sectionPointerDownRef.current = true;
			const now = performance.now();
			inputModalityRef.current = { kind: "touch", at: now };
			// Fresh grab wins instantly, from wherever the spring had
			// reached — the handoff is the presented offset, no jump. It also
			// reopens the gate and releases the overflow lock. Before the pin
			// and the classification: both read scrollTop, and only the
			// committed presented offset is the truth of where the page is.
			cancelSectionFlight();
			// A grab is a new gesture by definition: pin any leftover
			// overshoot back to the landing FIRST so the origin is
			// classified from the rest (top-zone / grid-rest), never from
			// a transient pixel below it (which would make this second
			// gesture "hero-born" and owe another crossing).
			pinGatedScroll();
			classifyGestureNow();
			lastMotionAtRef.current = now;
			prewarmToolbarPills();
		};
		const releaseGateContact = () => {
			sectionGateRef.current = releaseSectionGateContact(
				sectionGateRef.current,
			);
			if (sectionGateRef.current.shut && !sectionGateRef.current.flying)
				scheduleGateDecay();
		};
		// Contact tracking: touchstart/touchend are authoritative for
		// touch — a pointercancel just means the browser claimed the
		// scroll mid-drag (finger still down), so it must not read as a
		// release or the settle/boundary logic would fire under the finger.
		const onPointerUp = (event: PointerEvent) => {
			if (event.pointerType !== "touch") {
				sectionPointerDownRef.current = false;
				releaseGateContact();
			}
		};
		const onTouchStart = () => {
			sectionPointerDownRef.current = true;
			touchVelSamplesRef.current.length = 0;
			touchVelocityRef.current = 0;
			inputModalityRef.current = { kind: "touch", at: performance.now() };
			pinGatedScroll();
			classifyGestureNow();
			// Return-clamp physical boundary (rework 13): a deep-born touch
			// gesture runs with the grid rest as the scroller's native
			// minimum, so drag and fling physically stop there (zero painted
			// frames past it on the compositor, even across a main-thread
			// stall). Any other fresh origin restores normal coordinates so a
			// rest / top-zone gesture can cross home natively.
			if (gateEnabledRef.current) {
				const limit = thresholdNow();
				if (limit !== null) {
					if (
						!sectionGateRef.current.shut &&
						gestureOriginRef.current === "deep"
					) {
						enterReturnClamp(limit);
					} else if (returnClampRef.current > 0) {
						exitReturnClamp();
					}
				}
			}
			lastMotionAtRef.current = performance.now();
			prewarmToolbarPills();
			// Same new-gesture rule as pointerdown, for engines that do not
			// deliver it (the gate would otherwise stay shut under the finger).
			sectionGateRef.current = openSectionGate();
			clearGateDecay();
			syncGateLock();
		};
		const onPointerMove = (event: PointerEvent) => {
			// Keep the modality fresh while contact is active: a long
			// drag outlives the recency window, and the release/momentum
			// decisions read this timestamp.
			if (sectionPointerDownRef.current) {
				const now = performance.now();
				inputModalityRef.current = {
					kind: event.pointerType === "touch" ? "touch" : "wheel",
					at: now,
				};
				lastMotionAtRef.current = now;
			}
		};
		const onTouchMove = (event: TouchEvent) => {
			if (sectionPointerDownRef.current) {
				const now = performance.now();
				inputModalityRef.current = { kind: "touch", at: now };
				lastMotionAtRef.current = now;
				// Panel-cadence velocity (finger up = positive scroll
				// velocity): max of a 90ms window and a 32ms window — the
				// long window lags during flick acceleration and would
				// under-read the release velocity exactly when the lead
				// decision needs it most.
				const touch = event.touches[0];
				if (touch) {
					const samples = touchVelSamplesRef.current;
					samples.push({ y: touch.clientY, t: now });
					while (samples.length > 1 && now - samples[0].t > 90)
						samples.shift();
					if (samples.length > 1) {
						const velOver = (winMs: number) => {
							let oldest = samples[samples.length - 1];
							for (let i = samples.length - 1; i >= 0; i--) {
								oldest = samples[i];
								if (now - samples[i].t > winMs) break;
							}
							const spanMs = now - oldest.t;
							return spanMs > 0
								? ((oldest.y - touch.clientY) / spanMs) * 1000
								: 0;
						};
						const vLong = velOver(90);
						const vShort = velOver(32);
						const v =
							Math.sign(vShort) === Math.sign(vLong) &&
							Math.abs(vShort) > Math.abs(vLong)
								? vShort
								: vLong;
						touchVelocityRef.current = Math.max(-8000, Math.min(8000, v));
					}
				}
			}
		};
		const onTouchEnd = () => {
			sectionPointerDownRef.current = false;
			if (returnClampRef.current > 0) scheduleReturnClampExit();
			releaseGateContact();
		};
		const onKeyDown = () => {
			inputModalityRef.current = {
				kind: "keyboard",
				at: performance.now(),
			};
			cancelSectionFlight();
		};

		scroller.addEventListener("wheel", onWheel, { passive: false });
		scroller.addEventListener("pointerdown", onPointerDown);
		scroller.addEventListener("pointermove", onPointerMove, { passive: true });
		scroller.addEventListener("touchstart", onTouchStart, { passive: true });
		scroller.addEventListener("touchmove", onTouchMove, { passive: true });
		window.addEventListener("pointerup", onPointerUp);
		window.addEventListener("pointercancel", onPointerUp);
		window.addEventListener("touchend", onTouchEnd, { passive: true });
		window.addEventListener("touchcancel", onTouchEnd, { passive: true });
		document.addEventListener("keydown", onKeyDown, true);
		return () => {
			scroller.removeEventListener("wheel", onWheel);
			scroller.removeEventListener("pointerdown", onPointerDown);
			scroller.removeEventListener("pointermove", onPointerMove);
			scroller.removeEventListener("touchstart", onTouchStart);
			scroller.removeEventListener("touchmove", onTouchMove);
			window.removeEventListener("pointerup", onPointerUp);
			window.removeEventListener("pointercancel", onPointerUp);
			window.removeEventListener("touchend", onTouchEnd);
			window.removeEventListener("touchcancel", onTouchEnd);
			document.removeEventListener("keydown", onKeyDown, true);
			if (returnClampRef.current > 0) exitReturnClamp();
			cancelSectionFlight();
		};
	}, [
		twoSectionLayout,
		restMode,
		settingsPhase,
		gridLayoutOffsetTop,
		rideToSection,
		cancelSectionFlight,
		classifyGestureNow,
		clearGateDecay,
		syncGateLock,
		pinGatedScroll,
		prewarmToolbarPills,
		scheduleGateDecay,
		sectionFlightActiveNow,
		readScrollTop,
		writeScrollTop,
		enterReturnClamp,
		exitReturnClamp,
		scheduleReturnClampExit,
	]);

	const handleToolbarSelectFolder = useCallback(
		(id: string) => {
			handleSelectFolder(id);
			scrollToGridSection();
		},
		[handleSelectFolder, scrollToGridSection],
	);
	const handleToolbarBack = useCallback(() => {
		handleBack();
		scrollToGridSection();
	}, [handleBack, scrollToGridSection]);
	const handleToolbarForward = useCallback(() => {
		handleForward();
		scrollToGridSection();
	}, [handleForward, scrollToGridSection]);

	// Select every bookmark and subfolder in the current view. Keep native
	// select-all available inside editable and settings-owned surfaces.
	useEffect(() => {
		function handleSelectAllShortcut(e: KeyboardEvent) {
			if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "a") return;
			const target = e.target;
			if (
				target instanceof HTMLElement &&
				target.closest(
					'input, textarea, [contenteditable="true"], [role="dialog"], [data-settings-panel], [data-settings-ui]',
				)
			) {
				return;
			}
			if (selectableItems.length === 0) return;
			e.preventDefault();
			useSelectionStore.getState().addAll(selectableItems);
		}
		document.addEventListener("keydown", handleSelectAllShortcut);
		return () =>
			document.removeEventListener("keydown", handleSelectAllShortcut);
	}, [selectableItems]);

	// Clear multi-selection on left-pressing truly blank surface. Everything
	// interactive is excluded: grid cells manage their own click semantics,
	// the tabbar header stays navigable, and floating layers (settings and
	// its portals, the tray, toasts, menus, dialogs) never cost the user
	// their carried selection. Non-primary buttons never clear either, so
	// right-clicking blank space keeps the selection for menu actions.
	useEffect(() => {
		function handlePointerDown(e: PointerEvent) {
			if (e.pointerType === "mouse" && e.button !== 0) return;
			if (isInteractiveTarget(e.target) || isScrollGutterPress(e)) return;
			useSelectionStore.getState().clear();
		}
		window.addEventListener("pointerdown", handlePointerDown);
		return () => window.removeEventListener("pointerdown", handlePointerDown);
	}, []);

	const toolbarInnerContent = (
		<>
			<NavigationToolbar
				compactLayout={twoSectionCompact}
				rootFolders={rootFolders}
				activeRootId={activeRootId}
				navigationDirection={navigation.direction}
				breadcrumb={breadcrumb}
				canGoBack={navigationHistory.back.length > 0}
				canGoForward={navigationHistory.forward.length > 0}
				onBack={handleToolbarBack}
				onForward={handleToolbarForward}
				onSelectFolder={handleToolbarSelectFolder}
				onAddFolder={handleAddRootFolder}
				onNewRootFolder={() => handleNewSubfolder(null)}
				onNewSubfolder={handleNewSubfolder}
				onDeleteFolder={handleDeleteFolder}
				onPreviewReorderFolders={handleReorderTabFolders}
				onCommitReorderFolders={handleCommitReorderTabFolders}
				onDropCards={handleTabDrop}
				onMoveFolders={handleTabDrop}
				onMoveFolderToRoot={handleMoveFolderToRoot}
				isRootFolder={isRootFolder}
				canNestFolder={canNestFolder}
			/>
			<div className="pointer-events-auto flex min-w-0 items-center gap-1.5">
				<span className="speed-dial-weather-toolbar-slot">
					<WeatherToolbar />
				</span>
			</div>
		</>
	);

	return (
		<AppearanceProvider>
			<GlassSceneGate>
			<PageContextMenu
				onOpenShortcutSettings={() => handleOpenSettings("bookmarks")}
				onAddQuickLink={() =>
					handleOpenSettings("bookmarks", { type: "add-link" })
				}
				onAddFolder={() => handleNewSubfolder(activeFolderId)}
				onSelectAll={selectableItems.length > 0 ? handleSelectAll : undefined}
				missingPreviewCount={missingPreviewCount}
				onRefreshMissing={() => void requestMissingRefresh()}
				onOpenHistory={() => setHistoryOpen(true)}
				onOpenGeneralSettings={() => handleOpenSettings("general")}
				onEnterRestMode={enterRestMode}
				enabled={!restMode}
			>
				<SettingsMotionWorkspace>
					<div
						className="relative flex h-full min-h-0 min-w-0 flex-1"
						data-settings-workspace-panels="true"
					>
						<SidebarInset
							className="h-full min-h-0 min-w-0 bg-transparent p-0"
							data-speed-dial-inset="true"
						>
							<SettingsMotionFrame
								ref={frameRef}
								className={cn(
									"squircle relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
									wakeActive && "ktab-wake",
								)}
								data-rest-mode={restMode ? "true" : undefined}
								data-two-section={twoSectionLayout ? "true" : undefined}
								data-two-section-compact={
									twoSectionCompact ? "true" : undefined
								}
								data-search-stuck-presentation={stuckPresentation}
								data-active-folder-id={activeFolderId}
								data-folder-depth={breadcrumb.length}
								data-speed-dial-frame="true"
							>
								{!restMode && (
									<>
										<div
											ref={appToolbarRef}
											// Two-section hero: the navbar is out of the
											// section entirely — the guard marks it inert, not
											// just faded, so it leaves the tab order and
											// assistive tree.
											className="speed-dial-app-toolbar pointer-events-none absolute inset-x-0 top-0 z-[var(--speed-dial-layer-app-toolbar)] flex h-14 items-center justify-end"
											data-speed-dial-app-toolbar="true"
											data-material={
												appearanceMode === "liquid" ? "liquid" : "flat"
											}
										>
											{/* Inner spring layer: the outer toolbar keeps
											    its mobile stuck-search glide (CSS transform),
											    this wrapper owns the section enter/exit so
											    the two transforms compose instead of
											    overwriting each other. Full transform
											    strings hand the tween to WAAPI (motion
											    <14.2 shorthands stay on the main thread
											    while the page is scrolling). */}
											{twoSectionLayout ? (
												<div
													ref={toolbarInnerRef}
													className="speed-dial-toolbar-inner absolute inset-0 flex items-center justify-end"
												>
													{toolbarInnerContent}
												</div>
											) : (
												<motion.div
													ref={toolbarInnerRef}
													className="speed-dial-toolbar-inner absolute inset-0 flex items-center justify-end"
													style={{ transformOrigin: "50% 0%" }}
													initial={false}
													animate={
														reduceMotion
															? {
																	opacity: 1,
																	transition: {
																		duration: DURATION.feedback,
																		ease: EASE.out,
																	},
																}
															: {
																	transform: "translateY(0%) scale(1)",
																	opacity: 1,
																	transition: {
																		transform: { ...SPRING.panel },
																		opacity: {
																			duration: 0.22,
																			ease: EASE.out,
																		},
																	},
																}
													}
												>
													{toolbarInnerContent}
												</motion.div>
											)}
										</div>
										<ToolbarVisibilityGuard
											enabled={twoSectionLayout}
											compactViewport={twoSectionCompact}
											toolbarRef={appToolbarRef}
											scrollerRef={speedDialScrollRef}
										/>
										{/* Search/Settings: top-right on the spacious tier,
										    a floating pill at the bottom-right on compact
										    (aligned with the photo credit's baseline) —
										    geometry lives in product.css under
										    .speed-dial-floating-actions. */}
										<div className="speed-dial-floating-actions pointer-events-auto">
											<SettingsMotionToolbarActions
												onSettings={handleToggleSettings}
												onSearch={handleToggleSearch}
												searchEnabled={searchEnabled}
												quickAccessEnabled={searchQuickAccessEnabled}
												searchBarSticks={
													searchEnabled &&
													(compactViewport || twoSectionCompact)
												}
											/>
										</div>
									</>
								)}
								<HomeSurface
									restMode={restMode}
									setupReady={setupReady}
									pagerSide={pagerSide}
									pagerPreloaded={pagerPreloaded}
									pagerStableNavigation={pagerStableNavigation}
									mediaUndeferredIds={mediaUndeferredRef.current}
									activeFolderId={activeFolderId}
									cards={cards}
									subfolders={subfolders}
									folderPagerTrackRef={folderPagerTrackRef}
									pagerPreviousView={pagerPreviousView}
									pagerNextView={pagerNextView}
									showPagerPrevious={showPagerPrevious}
									showPagerNext={showPagerNext}
									allCards={allCards}
									allFolders={folders}
									itemOrder={itemOrder}
									cardCounts={cardCounts}
									previewCards={previewCards}
									navigation={navigation}
									isEmpty={isEmpty}
									currentFolderName={currentFolderName}
									historyOpen={historyOpen}
									pageIds={pageIds}
									speedDialScrollRef={speedDialScrollRef}
									gridSectionRef={gridSectionRef}
									stageRef={stageRef}
									heroSectionRef={heroSectionRef}
									twoSectionLayout={twoSectionLayout}
									searchAnchorRef={searchAnchorRef}
									unifiedSearchRef={unifiedSearchRef}
									onExitRestMode={exitRestMode}
									onSelectFolder={handleSelectFolder}
									onOpenSettings={handleOpenSettings}
									onDelete={deleteCard}
									onDeleteFolder={handleDeleteFolder}
									onNewSubfolder={handleNewSubfolder}
									onMoveItems={handleMoveItems}
									onLiveReorder={handleLiveReorder}
									onReorderGroup={handleReorderGroup}
									onInsertCardsAt={handleInsertCardsAt}
									onPreviewDrop={handlePreviewDrop}
									onCombineCards={handleCombineCards}
									canNestFolder={canNestFolder}
									onSelectAll={handleSelectAll}
									onHistoryOpenChange={setHistoryOpen}
								/>
							</SettingsMotionFrame>
						</SidebarInset>

						<SettingsMotionSidebar />
					</div>

					<ThemedToaster />
					<RefreshProgressToast />
				</SettingsMotionWorkspace>
			</PageContextMenu>
			</GlassSceneGate>
		</AppearanceProvider>
	);
}
