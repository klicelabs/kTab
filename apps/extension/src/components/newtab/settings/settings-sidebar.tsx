import { Button } from "@ktab/ui/components/button";
import { ButtonGroup } from "@ktab/ui/components/button-group";
import { GlassButtonGroup } from "@ktab/ui/components/glass-button-group";
import { Sidebar } from "@ktab/ui/components/sidebar";
import { Icon } from "@ktab/ui/icons/icon";
import { isBelowBreakpoint } from "@ktab/ui/lib/breakpoints";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { flatSurface } from "@ktab/ui/lib/surface";
import { glassForeground, glassShape } from "@ktab/ui/product/glass";
import { useKtabGlassRegistration } from "@ktab/ui/product/glass-registration";
import { AnimatePresence, motion } from "motion/react";
import {
	startTransition,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { useMeasuredWidth } from "../../../hooks/use-measured-width";
import {
	PAGE_VARIANTS,
	type PageMotionContext,
} from "../../../lib/page-motion";
import { cn } from "../../../lib/utils";
import { useHistoryStore } from "../../../stores/history-store";
import { useAppearance } from "../appearance-provider";
import { AdvancedPane } from "./panes/advanced-pane";
import { AppearancePane } from "./panes/appearance-pane";
import { BookmarksPane } from "./panes/bookmarks-pane";
import { GeneralPane } from "./panes/general-pane";
import { SearchPane } from "./panes/search-pane";
import { WallpaperPane } from "./panes/wallpaper-pane";
import { WidgetsPane } from "./panes/widgets-pane";
import { SETTINGS_CATEGORY_CHROME } from "./settings-categories";
import { SettingsMobileList } from "./settings-mobile-list";
import {
	pushSettingsHistoryEntry,
	SETTINGS_MOBILE_LIST_ROUTE,
	type SettingsMobileRoute,
	settingsMobileBackTarget,
	stepSettingsBrowserHistory,
	unwindSettingsHistory,
} from "./settings-mobile-route";
import {
	filterSettingsPaneGroups,
	SETTINGS_SEARCH_ENTRIES,
	searchSettingsEntries,
} from "./settings-search";
import {
	canStepSettingsNavigation,
	createSettingsNavigation,
	pushSettingsNavigation,
	SETTINGS_PANE_LABELS,
	type SettingsNavigationState,
	type SettingsPaneId,
	type SettingsSidebarProps,
	stepSettingsNavigation,
} from "./settings-types";
import { SettingsEmpty } from "./shared/settings-feedback";
import { SettingsSearchField } from "./shared/settings-search-field";
import { SettingsShellProvider } from "./shared/settings-shell-context";
import {
	SETTINGS_CONTENT_COLUMN,
	SETTINGS_CONTENT_PADDING,
	SETTINGS_FOCUS_RING,
	SETTINGS_HEADER_HEIGHT,
	SETTINGS_HEADER_INSET,
	SETTINGS_HISTORY_BUTTON,
	SETTINGS_LABEL,
	SETTINGS_NAV_ITEM,
	SETTINGS_NAV_TILE,
	SETTINGS_RADIUS,
	SETTINGS_SIDEBAR_COLUMN,
} from "./shared/settings-tokens";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
	const query = window.matchMedia(REDUCED_MOTION_QUERY);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

function readReducedMotion() {
	return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function serverReducedMotion() {
	return false;
}

/**
 * Settings is one floating window over a stable Home, modelled on macOS
 * System Settings: traffic lights, search and categories on the left; a
 * Back/Forward header and grouped cards on the right. Only this window and its
 * backdrop animate — Home's layout and wallpaper never change.
 */
export function SettingsSidebar({
	open,
	onClose,
	onOpenComplete,
	onCloseComplete,
	initialPane,
	initialAction,
}: SettingsSidebarProps) {
	const { isLiquid } = useAppearance();
	// Glass lives ONLY on the settings SIDEBAR rail (round 3): the rail column
	// is the one lib regular surface (left corners = --shape-panel token, right
	// flush against the content column). The main content area is the calm
	// opaque theme surface; compact mobile is an opaque full page with no glass.
	const [railElement, setRailElement] = useState<HTMLElement | null>(null);
	const [navigation, setNavigation] = useState<SettingsNavigationState>(() =>
		createSettingsNavigation(initialPane),
	);
	const [paneDirection, setPaneDirection] = useState<1 | -1>(1);
	const [query, setQuery] = useState("");
	// Compact route: the grouped list is the root, a pane is one subpage.
	const [mobileRoute, setMobileRoute] = useState<SettingsMobileRoute>(
		SETTINGS_MOBILE_LIST_ROUTE,
	);
	// The surface's OWN width decides which shell renders — a narrow window with
	// a pulled-out sheet and a wide window with a squeezed panel must not agree.
	const [panelRef, panelWidth] = useMeasuredWidth<HTMLDivElement>();
	const compact =
		panelWidth !== null && isBelowBreakpoint("compact", panelWidth);
	// Glass rail in the spacious shell only; the radius is read from the rail's
	// own class (rounded-l-[var(--shape-panel)] rounded-r-none) and re-read
	// live whenever Corner rounding changes (glass-registration observer).
	useKtabGlassRegistration(
		railElement,
		isLiquid && !compact,
		{ material: "regular" },
		`settings-sidebar-rail:${isLiquid ? "glass" : "flat"}`,
	);
	// Motion 13's hook snapshots this preference at mount. A retained drawer
	// must also react to changes, or CSS can stop motion while JS awaits its end.
	const reduceMotion = useSyncExternalStore(
		subscribeReducedMotion,
		readReducedMotion,
		serverReducedMotion,
	);
	// Paint the small shell first. The controls mount in a concurrent render,
	// so a cold open does not put their entire React tree in the input commit.
	const [contentReady, setContentReady] = useState(false);
	const paneMotionContext: PageMotionContext = {
		direction: paneDirection === 1 ? "forward" : "back",
		kind: "settings",
		reduceMotion,
	};
	useEffect(() => {
		// Let the browser present the shell and start its native transition
		// before mounting the controls, including their layout measurements.
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => {
				startTransition(() => setContentReady(true));
			});
		});
		return () => cancelAnimationFrame(frame);
	}, []);

	const contentRef = useRef<HTMLElement>(null);
	const slotRef = useRef<HTMLDivElement>(null);
	const wasOpenRef = useRef(open);
	const focusAfterEnterRef = useRef(open);
	const restoreFocusRef = useRef(false);

	// Keep the subtree inert while it is offscreen. During motion, changing
	// inert would invalidate every descendant's style tree; the transition
	// boundary toggles it after the panel is no longer moving.
	// P2: a fresh mount that starts open never runs the enter transform
	// transition, so no transitionend would ever lift `inert` — the panel
	// would stay visible-but-dead. Only arm inert when mounting closed.
	// biome-ignore lint/correctness/useExhaustiveDependencies: mount-only arm; `open` is read intentionally once, transitions own it afterwards.
	useLayoutEffect(() => {
		if (!open) slotRef.current?.setAttribute("inert", "");
	}, []);

	useEffect(() => {
		if (!open) return;
		const nextNavigation = createSettingsNavigation(initialPane);
		setQuery("");
		setPaneDirection(1);
		setNavigation((current) => {
			const sameEntries =
				current.entries.length === nextNavigation.entries.length &&
				current.entries.every(
					(entry, index) => entry === nextNavigation.entries[index],
				);
			return current.index === nextNavigation.index && sameEntries
				? current
				: nextNavigation;
		});
	}, [initialPane, open]);

	// Compact opens at its root list, exactly like the iOS Settings app. Only a
	// deep action ("Edit this link") lands inside a pane, because that is the
	// surface the person asked for.
	// biome-ignore lint/correctness/useExhaustiveDependencies: opening is the trigger; a new action prop mid-open must not reset the route.
	useEffect(() => {
		if (!open) return;
		setMobileRoute(initialAction ? "pane" : SETTINGS_MOBILE_LIST_ROUTE);
	}, [open]);

	useEffect(() => {
		if (open && !wasOpenRef.current) {
			focusAfterEnterRef.current = true;
		}
		wasOpenRef.current = open;
	}, [open]);

	useEffect(() => {
		if (open) return;
		const activeElement = document.activeElement;
		const focusReturnedFromSidebar =
			restoreFocusRef.current ||
			(activeElement instanceof HTMLElement &&
				Boolean(activeElement.closest("[data-settings-sidebar-slot]")));
		restoreFocusRef.current = false;
		if (!focusReturnedFromSidebar) return;
		// Home's trigger subscribes separately and may still be inert in this
		// passive effect. Restore only after that sibling has committed too.
		const frame = requestAnimationFrame(() => {
			document
				.getElementById("settings-trigger")
				?.focus({ preventScroll: true });
		});
		return () => cancelAnimationFrame(frame);
	}, [open]);

	const completeTransition = useCallback(() => {
		if (open) {
			slotRef.current?.removeAttribute("inert");
			if (focusAfterEnterRef.current) {
				focusAfterEnterRef.current = false;
				// Mobile never autofocuses into Settings: the compact shell's
				// category buttons don't exist, so the old fallback landed on
				// the search input and raised the keyboard on every entry.
				// Fine pointers (desktop) keep the keyboard-first landing.
				if (window.matchMedia("(pointer: fine)").matches) {
					const target =
						slotRef.current?.querySelector<HTMLButtonElement>(
							'[data-settings-category][aria-current="page"]',
						) ??
						slotRef.current?.querySelector<HTMLInputElement>(
							"[data-settings-search-input]",
						);
					target?.focus({ preventScroll: true });
				}
			}
			onOpenComplete?.();
			return;
		}
		slotRef.current?.setAttribute("inert", "");
		onCloseComplete?.();
	}, [onCloseComplete, onOpenComplete, open]);

	useEffect(() => {
		if (reduceMotion) {
			completeTransition();
			return;
		}
		// Cancellation, a hidden page or an interrupted first frame can omit
		// transitionend. Finish both presence and inert/focus at the same boundary.
		const timeout = window.setTimeout(completeTransition, 400);
		return () => window.clearTimeout(timeout);
	}, [completeTransition, reduceMotion]);

	const activePane: SettingsPaneId =
		navigation.entries[navigation.index] ?? initialPane ?? "general";
	const activePaneLabel = SETTINGS_PANE_LABELS[activePane];
	const queryText = query.trim();
	const isSearching = queryText.length > 0;
	const visibleSearchEntries = useMemo(
		() =>
			compact
				? SETTINGS_SEARCH_ENTRIES.filter((entry) => !entry.desktopOnly)
				: SETTINGS_SEARCH_ENTRIES,
		[compact],
	);
	const searchGroups = useMemo(
		() => filterSettingsPaneGroups(query, undefined, visibleSearchEntries),
		[query, visibleSearchEntries],
	);
	const searchHits = useMemo(
		() => searchSettingsEntries(query, visibleSearchEntries),
		[query, visibleSearchEntries],
	);
	const canGoBack = canStepSettingsNavigation(navigation, "back");
	const canGoForward = canStepSettingsNavigation(navigation, "forward");

	// Every compact level above the dashboard owns one history entry, so the
	// browser/OS Back and the sheet's Back are the SAME gesture — one stack,
	// no second copy of the route to keep in sync.
	const mobileHistoryDepth = useRef(0);
	const pushMobileHistory = useCallback(() => {
		if (pushSettingsHistoryEntry()) mobileHistoryDepth.current += 1;
	}, []);

	const navigateTo = useCallback(
		(pane: SettingsPaneId) => {
			setQuery("");
			setPaneDirection(1);
			setNavigation((state) => pushSettingsNavigation(state, pane));
			// Inside the compact shell a link from one pane to another is a
			// new subpage, so it owns a history entry like any other level.
			if (compact && mobileRoute === "pane") pushMobileHistory();
		},
		// biome-ignore lint/correctness/useExhaustiveDependencies: pushMobileHistory only touches a ref and the browser stack.
		[compact, mobileRoute],
	);

	const stepHistory = useCallback((direction: "back" | "forward") => {
		setQuery("");
		setPaneDirection(direction === "back" ? -1 : 1);
		setNavigation((state) => stepSettingsNavigation(state, direction));
	}, []);

	const clearSearch = useCallback(() => {
		setQuery("");
		slotRef.current
			?.querySelector<HTMLInputElement>("[data-settings-search-input]")
			?.focus({ preventScroll: true });
	}, []);

	const handleClose = useCallback(() => {
		const activeElement = document.activeElement;
		restoreFocusRef.current =
			activeElement instanceof HTMLElement &&
			Boolean(activeElement.closest("[data-settings-sidebar-slot]"));
		onClose();
	}, [onClose]);

	// Entering a subpage starts a fresh pane history: the tapped pane is the
	// only entry, so Back from it returns to the list (one level) while an
	// in-pane link drawn from that pane can still be walked back through.
	const openMobilePane = useCallback(
		(pane: SettingsPaneId) => {
			setQuery("");
			setPaneDirection(1);
			setNavigation(createSettingsNavigation(pane));
			setMobileRoute("pane");
			pushMobileHistory();
		},
		[pushMobileHistory],
	);

	/** One level up: subpage → its previous pane → list → closed. */
	const applyMobileBack = useCallback(() => {
		const target = settingsMobileBackTarget(mobileRoute, canGoBack);
		if (target === "close") {
			handleClose();
			return;
		}
		if (target === "previous-pane") {
			stepHistory("back");
			return;
		}
		setQuery("");
		setMobileRoute(SETTINGS_MOBILE_LIST_ROUTE);
	}, [canGoBack, handleClose, mobileRoute, stepHistory]);
	const applyMobileBackRef = useRef(applyMobileBack);
	applyMobileBackRef.current = applyMobileBack;

	// The sheet's Back presses the browser's Back, so a phone's system gesture
	// and the on-screen button can never land on different levels.
	const stepMobileBack = useCallback(() => {
		if (mobileHistoryDepth.current > 0 && stepSettingsBrowserHistory()) return;
		applyMobileBackRef.current();
	}, []);

	// Own the stack while the compact shell is on screen: one entry for the
	// sheet itself (so Back from the list closes it instead of leaving the
	// dashboard) plus one per subpage, and popstate is the only thing that
	// moves the route backwards.
	useEffect(() => {
		if (!open || !compact) {
			// Closing returns every entry the sheet pushed; without this a later
			// Back press would walk through ghost levels of a closed sheet.
			unwindSettingsHistory(mobileHistoryDepth.current);
			mobileHistoryDepth.current = 0;
			return;
		}
		const onPopState = () => {
			mobileHistoryDepth.current = Math.max(0, mobileHistoryDepth.current - 1);
			applyMobileBackRef.current();
		};
		if (mobileHistoryDepth.current === 0) pushMobileHistory();
		window.addEventListener("popstate", onPopState);
		return () => window.removeEventListener("popstate", onPopState);
	}, [compact, open, pushMobileHistory]);

	// A subpage is a new view. Move focus to its title so a keyboard or screen
	// reader lands on the page it just opened instead of staying on the row
	// that pushed it (which no longer exists).
	// biome-ignore lint/correctness/useExhaustiveDependencies: the route and pane are the trigger; focus moves once per view.
	useEffect(() => {
		if (!compact || mobileRoute !== "pane") return;
		const frame = requestAnimationFrame(() => {
			document
				.getElementById("settings-panel-title")
				?.focus({ preventScroll: true });
		});
		return () => cancelAnimationFrame(frame);
	}, [compact, mobileRoute, activePane]);

	// A modal panel still shares Escape with the rest of the dashboard. It does
	// not lock body scroll: Home stays a static sibling behind the window, and
	// the page itself fits the viewport.
	useEffect(() => {
		if (!open) return;
		function handleKeyDown(event: KeyboardEvent) {
			if (event.key !== "Escape") return;
			// A focused unified Search owns Escape first. Let it collapse its
			// floating result surface without dismissing the sibling panel.
			if (event.defaultPrevented) return;
			// M16: an open history confirmation claimed this Esc in the
			// capture phase (preventDefault + stopPropagation). Stand down —
			// one physical Esc must never cancel the confirmation AND close
			// settings together.
			if (useHistoryStore.getState().pending) return;
			event.preventDefault();
			handleClose();
		}
		// After nested controls, before Home's window-level clear-selection
		// handler. Idle preparation must not make ownership registration-order dependent.
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [handleClose, open]);

	// Pane and query changes are the trigger; the scroll node is a stable ref.
	// biome-ignore lint/correctness/useExhaustiveDependencies: activePane/queryText intentionally re-run the reset.
	useEffect(() => {
		const frame = requestAnimationFrame(() => {
			contentRef.current?.scrollTo({ top: 0, behavior: "auto" });
		});
		return () => cancelAnimationFrame(frame);
	}, [activePane, queryText]);

	// Modal focus containment. Portalled menus manage their own loop; Tab may
	// never leave the window while it is the active surface.
	function handlePanelKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
		if (event.key !== "Tab") return;
		const panel = slotRef.current?.querySelector<HTMLElement>(
			"[data-slot=sidebar]",
		);
		if (!panel) return;
		const focusable = Array.from(
			panel.querySelectorAll<HTMLElement>(
				'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
			),
		).filter(
			(element) =>
				element.offsetWidth > 0 ||
				element.offsetHeight > 0 ||
				element === document.activeElement,
		);
		if (focusable.length === 0) return;
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}

	// One pane body for both shells: the desktop content column and the compact
	// subpage render the identical pane, so a row can never exist in one layout
	// and not the other. The shell context lets panes hide desktop-only
	// controls (keyboard shortcuts, manual grid density, hover) on compact —
	// presentation only; stored values are untouched.
	const paneContent = (
		<SettingsShellProvider value={compact}>
			<AnimatePresence
				initial={false}
				mode="popLayout"
				custom={paneMotionContext}
			>
				{!contentReady ? null : (
					<motion.div
						key={activePane}
						initial="initial"
						animate="animate"
						exit="exit"
						variants={PAGE_VARIANTS}
						custom={paneMotionContext}
						className="w-full [grid-area:1/1]"
					>
						{activePane === "general" && <GeneralPane />}
						{activePane === "appearance" && (
							<AppearancePane onOpenWallpaper={() => navigateTo("wallpaper")} />
						)}
						{activePane === "wallpaper" && <WallpaperPane />}
						{activePane === "widgets" && <WidgetsPane />}
						{activePane === "search" && <SearchPane />}
						{activePane === "bookmarks" && (
							<BookmarksPane initialAction={initialAction} />
						)}
						{activePane === "advanced" && (
							<AdvancedPane onCloseParent={onClose} />
						)}
					</motion.div>
				)}
			</AnimatePresence>
		</SettingsShellProvider>
	);

	return (
		<div
			ref={slotRef}
			className="flex min-h-0 min-w-0 shrink-0 justify-center overflow-hidden"
			data-settings-open={open ? "true" : "false"}
			data-settings-sidebar-slot="true"
			aria-hidden={!open}
			onKeyDown={handlePanelKeyDown}
		>
			<div
				aria-hidden="true"
				data-settings-backdrop="true"
				onPointerDown={handleClose}
			/>
			<Sidebar
				side="left"
				variant="sidebar"
				collapsible="none"
				id="settings-sidebar"
				role="dialog"
				aria-modal={open ? "true" : undefined}
				aria-label="Settings"
				data-settings-panel="true"
				onTransitionEnd={(event) => {
					if (
						event.target === event.currentTarget &&
						event.propertyName === "transform"
					) {
						completeTransition();
					}
				}}
				className={cn(
					"h-full min-h-0 min-w-0 shrink-0",
					compact ? "rounded-none" : glassShape("panel"),
				)}
			>
				<div
					ref={panelRef}
					className={cn(
						"flex h-full min-h-0 w-full",
						compact ? "flex-col" : "max-[760px]:flex-col",
					)}
					data-settings-shell={compact ? "compact" : "spacious"}
				>
					{compact ? (
						<div
							// Compact is a full page, not a floating window: the shell
							// itself owns the solid theme surface (no glass, no
							// backdrop showing through) edge-to-edge — see the
							// `data-settings-shell="compact"` rules in product.css.
							className="flex h-full min-h-0 w-full flex-col bg-white text-neutral-900 dark:bg-[#1e1e1e] dark:text-neutral-100"
							data-settings-mobile-shell="true"
						>
							{/* No traffic lights on mobile: the header is the Home
							    toolbar pattern — a ≥44px chevron back button beside the
							    page title. At the root list Back closes Settings; in a
							    pane it walks one history level, exactly like the
							    browser/OS Back gesture above. */}
							<header className="flex min-h-11 shrink-0 items-center gap-2 px-2 pt-[env(safe-area-inset-top)]">
								{/* Same material + shape as the floating gear group on
								    Home (glass when liquid, flat surface when flat),
								    standard ink instead of the accent, 44px tall. */}
								{isLiquid ? (
									<GlassButtonGroup
										aria-label={
											mobileRoute === "pane"
												? "Back to Settings"
												: "Back to Home"
										}
										glassVariant="liquid-refract"
										className="h-11 shrink-0"
									>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											onClick={
												mobileRoute === "pane" ? stepMobileBack : handleClose
											}
											data-settings-mobile-back="true"
											data-settings-close={
												mobileRoute === "list" ? "true" : undefined
											}
											aria-label={
												mobileRoute === "pane"
													? "Back to Settings"
													: "Back to Home"
											}
											title={
												mobileRoute === "pane"
													? "Back to Settings"
													: "Back to Home"
											}
											className={cn(
												"relative h-full w-11 hover:bg-transparent active:bg-transparent",
												glassForeground(),
												SETTINGS_FOCUS_RING,
											)}
										>
											<Icon
												name="chevron-left"
												size={20}
												strokeWidth={2.25}
												aria-hidden="true"
											/>
										</Button>
									</GlassButtonGroup>
								) : (
									<ButtonGroup
										aria-label={
											mobileRoute === "pane"
												? "Back to Settings"
												: "Back to Home"
										}
										className={cn(
											"h-11 shrink-0 shadow-none",
											ktabShape("toolbarGroup"),
											flatSurface("floating"),
										)}
									>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											onClick={
												mobileRoute === "pane" ? stepMobileBack : handleClose
											}
											data-settings-mobile-back="true"
											data-settings-close={
												mobileRoute === "list" ? "true" : undefined
											}
											aria-label={
												mobileRoute === "pane"
													? "Back to Settings"
													: "Back to Home"
											}
											title={
												mobileRoute === "pane"
													? "Back to Settings"
													: "Back to Home"
											}
											className={cn(
												"relative h-full w-11 text-flat-ink hover:bg-transparent active:bg-transparent",
												SETTINGS_FOCUS_RING,
											)}
										>
											<Icon
												name="chevron-left"
												size={20}
												strokeWidth={2.25}
												aria-hidden="true"
											/>
										</Button>
									</ButtonGroup>
								)}
								<h2
									id="settings-panel-title"
									aria-live="polite"
									tabIndex={-1}
									className="min-w-0 flex-1 truncate px-1 font-semibold text-[17px] tracking-[-0.01em] outline-none"
								>
									{mobileRoute === "list" ? "Settings" : activePaneLabel}
								</h2>
							</header>

							{mobileRoute === "list" ? (
								<div className="shrink-0 px-3 pt-1 pb-2">
									<SettingsSearchField
										value={query}
										onValueChange={setQuery}
										onClear={clearSearch}
									/>
								</div>
							) : null}

							<p className="sr-only" role="status" aria-live="polite">
								{isSearching && mobileRoute === "list"
									? searchHits.length === 1
										? "1 setting found"
										: `${searchHits.length} settings found`
									: ""}
							</p>

							<main
								ref={contentRef}
								aria-labelledby="settings-panel-title"
								className="settings-content-scroll scrollbar-hidden min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]"
							>
								{mobileRoute === "list" ? (
									searchGroups.length > 0 ? (
										<SettingsMobileList
											groups={searchGroups}
											onSelectPane={openMobilePane}
										/>
									) : (
										<SettingsEmpty
											icon="search"
											title="No settings found"
											description={`Nothing matches “${queryText}”.`}
										/>
									)
								) : (
									<div className="grid min-h-0 w-full">{paneContent}</div>
								)}
							</main>
						</div>
					) : (
						<>
							<div
								ref={setRailElement}
								className={cn(
									SETTINGS_SIDEBAR_COLUMN,
									"relative",
									// Round 4: the rail and the calm content column each own
									// the SAME outer panel radius token (left vs right corners);
									// the aside is transparent and no longer clips a second
									// background/outline. Both columns clip themselves so the lib
									// canvas bleed never spills into the content column.
									"overflow-hidden rounded-l-[var(--shape-panel,28px)] rounded-r-none",
									// Glass: the rail IS the lib surface. Flat: opaque flat face.
									isLiquid ? "" : "bg-[#f2f2f5] dark:bg-[#28282a]",
									"max-[760px]:grid max-[760px]:h-auto max-[760px]:w-full max-[760px]:grid-cols-[auto_1fr] max-[760px]:grid-rows-[auto_auto_auto]",
								)}
								data-settings-sidebar-column="true"
							>
								<div className="flex items-center gap-2 px-3 pt-3 pb-2.5 max-[760px]:col-start-1 max-[760px]:row-start-1 max-[760px]:self-center max-[760px]:p-2">
									<button
										type="button"
										onClick={handleClose}
										aria-label="Close settings"
										title="Close settings"
										data-settings-close="true"
										className="relative size-3 rounded-full border-0 bg-[#ff5f57] p-0 shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.16)] transition-[filter,transform] duration-150 after:absolute after:-inset-1.5 after:rounded-full hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ktab-accent)] active:scale-90"
									/>
									<span
										aria-hidden="true"
										className="size-3 rounded-full bg-[#febc2e] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.16)]"
									/>
									<span
										aria-hidden="true"
										className="size-3 rounded-full bg-[#28c840] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.16)]"
									/>
								</div>

								<div className="px-2.5 max-[760px]:col-start-2 max-[760px]:row-start-1 max-[760px]:self-center max-[760px]:p-2 max-[760px]:pl-0">
									<SettingsSearchField
										value={query}
										onValueChange={setQuery}
										onClear={clearSearch}
									/>
								</div>

								<div className="flex items-center gap-2.5 px-3 pt-3.5 pb-3 max-[760px]:col-span-2 max-[760px]:row-start-2 max-[760px]:px-2 max-[760px]:py-1">
									<img
										src="/icon/128.png"
										alt=""
										draggable={false}
										className="size-8 shrink-0 rounded-full bg-white object-cover shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.12)]"
									/>
									<div className="min-w-0">
										<p className="truncate font-semibold text-[12px] text-[var(--ktab-glass-foreground-primary)] leading-[1.3]">
											kTab
										</p>
										<p className="truncate text-[11px] text-[var(--ktab-glass-foreground-secondary)] leading-[1.35]">
											Local · free · no account
										</p>
									</div>
								</div>

								<nav
									aria-label="Settings categories"
									className="scrollbar-hidden flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-2 pb-3 max-[760px]:col-span-2 max-[760px]:row-start-3 max-[760px]:flex-none max-[760px]:flex-row max-[760px]:flex-wrap max-[760px]:items-center max-[760px]:gap-1.5 max-[760px]:overflow-visible max-[760px]:px-2 max-[760px]:pt-0 max-[760px]:pb-2"
								>
									{searchGroups.length > 0 ? (
										searchGroups.map((group) => (
											<div
												key={group.id}
												className="flex flex-col gap-0.5 max-[760px]:contents"
											>
												{group.panes.map((pane) => {
													const selected = pane === activePane && !isSearching;
													const chrome = SETTINGS_CATEGORY_CHROME[pane];
													return (
														<button
															key={pane}
															type="button"
															data-settings-category={pane}
															aria-current={selected ? "page" : undefined}
															onClick={() => navigateTo(pane)}
															className={cn(
																SETTINGS_NAV_ITEM,
																SETTINGS_RADIUS.control,
																SETTINGS_FOCUS_RING,
																"max-[760px]:w-auto max-[760px]:shrink-0",
																selected
																	? "bg-[var(--ktab-nav-selection)] text-[var(--ktab-nav-selection-foreground)] hover:bg-[var(--ktab-nav-selection)] dark:hover:bg-[var(--ktab-nav-selection)]"
																	: null,
															)}
														>
															<span
																className={cn(
																	SETTINGS_NAV_TILE,
																	SETTINGS_RADIUS.pill,
																	selected ? "bg-white/20" : chrome.tile,
																)}
															>
																<Icon
																	name={chrome.icon}
																	size={14}
																	strokeWidth={2.25}
																	aria-hidden="true"
																/>
															</span>
															<span className="min-w-0 flex-1 truncate max-[760px]:flex-none">
																{SETTINGS_PANE_LABELS[pane]}
															</span>
														</button>
													);
												})}
											</div>
										))
									) : (
										<p className="px-2 py-1 text-[11px] text-[var(--ktab-glass-foreground-secondary)]">
											No matching categories
										</p>
									)}
								</nav>
							</div>

							<div
								className={SETTINGS_CONTENT_COLUMN}
								data-settings-content-column="true"
							>
								<p className="sr-only" role="status" aria-live="polite">
									{isSearching
										? searchHits.length === 1
											? "1 setting found"
											: `${searchHits.length} settings found`
										: ""}
								</p>
								<header
									className={cn(
										"flex shrink-0 items-center gap-3 border-black/[0.06] border-b dark:border-white/[0.07]",
										SETTINGS_HEADER_HEIGHT,
										SETTINGS_HEADER_INSET,
									)}
								>
									<fieldset
										aria-label="Navigation history"
										className="m-0 flex shrink-0 items-center rounded-full border-0 bg-neutral-900/[0.055] p-0.5 dark:bg-white/[0.08]"
									>
										<button
											type="button"
											onClick={() => stepHistory("back")}
											disabled={!canGoBack}
											aria-label={
												canGoBack
													? `Back to ${SETTINGS_PANE_LABELS[navigation.entries[navigation.index - 1]]}`
													: "Back"
											}
											className={cn(
												SETTINGS_HISTORY_BUTTON,
												SETTINGS_FOCUS_RING,
											)}
										>
											<Icon
												name="chevron-left"
												size={15}
												strokeWidth={2}
												aria-hidden="true"
											/>
										</button>
										<span
											aria-hidden="true"
											className="h-3.5 w-px bg-black/10 dark:bg-white/15"
										/>
										<button
											type="button"
											onClick={() => stepHistory("forward")}
											disabled={!canGoForward}
											aria-label="Go forward"
											className={cn(
												SETTINGS_HISTORY_BUTTON,
												SETTINGS_FOCUS_RING,
											)}
										>
											<Icon
												name="chevron-right"
												size={15}
												strokeWidth={2}
												aria-hidden="true"
											/>
										</button>
									</fieldset>
									<h2
										id="settings-panel-title"
										className="min-w-0 flex-1 truncate font-semibold text-[15px] tracking-[-0.01em]"
										aria-live="polite"
									>
										{isSearching ? "Search Results" : activePaneLabel}
									</h2>
								</header>

								<main
									id="settings-page-content"
									ref={contentRef}
									className={cn(
										"settings-content-scroll scrollbar-hidden min-h-0 flex-1 overflow-y-auto",
										SETTINGS_CONTENT_PADDING,
									)}
									aria-labelledby="settings-panel-title"
								>
									<div className="grid min-h-0 w-full">
										{isSearching ? (
											<div
												className="flex flex-col gap-2"
												data-settings-search-results
											>
												{searchHits.length > 0 ? (
													<div className="flex flex-col gap-2">
														<p className="px-1 font-medium text-[11px] text-neutral-500 dark:text-neutral-400">
															{searchHits.length === 1
																? "1 setting found"
																: `${searchHits.length} settings found`}
														</p>
														<div
															className={cn(
																"overflow-hidden",
																SETTINGS_RADIUS.section,
																"border border-black/[0.06] bg-neutral-900/[0.035] dark:border-white/[0.07] dark:bg-white/[0.04]",
															)}
														>
															{searchHits.map((hit) => (
																<button
																	key={`${hit.pane}-${hit.label}`}
																	type="button"
																	data-settings-search-result={hit.pane}
																	onClick={() => navigateTo(hit.pane)}
																	className={cn(
																		"flex min-h-12 w-full items-center gap-3 border-black/[0.06] border-t px-3 py-2.5 text-left transition-colors duration-150 first:border-t-0 hover:bg-[var(--ktab-nav-selection)] hover:text-[var(--ktab-nav-selection-foreground)] dark:border-white/[0.07]",
																		SETTINGS_FOCUS_RING,
																	)}
																>
																	<span className="min-w-0 flex-1">
																		<span className={SETTINGS_LABEL}>
																			{hit.label}
																		</span>
																	</span>
																	<span className="shrink-0 text-[11px] text-neutral-500 dark:text-neutral-400">
																		{SETTINGS_PANE_LABELS[hit.pane]}
																	</span>
																	<Icon
																		name="chevron-right"
																		size={14}
																		className="shrink-0 text-neutral-400 dark:text-neutral-500"
																		aria-hidden="true"
																	/>
																</button>
															))}
														</div>
													</div>
												) : (
													<SettingsEmpty
														icon="search"
														title="No settings found"
														description={`Nothing matches “${queryText}”.`}
													/>
												)}
											</div>
										) : (
											paneContent
										)}
									</div>
								</main>
							</div>
						</>
					)}
				</div>
			</Sidebar>
		</div>
	);
}
