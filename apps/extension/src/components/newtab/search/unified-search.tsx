"use client";

import {
	ContextMenu,
	ContextMenuCheckboxItem,
	ContextMenuContent,
	ContextMenuRadioGroup,
	ContextMenuRadioItem,
	ContextMenuSeparator,
	ContextMenuSub,
	ContextMenuSubContent,
	ContextMenuSubTrigger,
	ContextMenuTrigger,
} from "@ktab/ui/components/motion/context-menu";
import { SharedLayoutBg } from "@ktab/ui/components/motion/shared-layout-bg";
import { Icon } from "@ktab/ui/icons/icon";
import { EASE_OUT_CSS } from "@ktab/ui/lib/ease";
import { DURATION, EASE } from "@ktab/ui/lib/motion";
import { ktabShape } from "@ktab/ui/lib/shapes";
import {
	glassDropdownItem,
	glassForeground,
	glassMenu,
} from "@ktab/ui/product/glass";
import { KtabSearchField } from "@ktab/ui/product/search-field";
import { BorderBeam } from "border-beam";
import { motion, useReducedMotion } from "motion/react";
import {
	type CSSProperties,
	forwardRef,
	type KeyboardEvent,
	memo,
	startTransition,
	useCallback,
	useEffect,
	useImperativeHandle,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { useSvgIcon } from "../../../hooks/use-svg-icon";
import {
	SEARCH_ENGINES,
	SEARCH_WIDTH_EXPANDED,
	SEARCH_WIDTH_MIN,
} from "../../../lib/constants";
import { getBreadcrumb } from "../../../lib/folder-tree";
import { createSearchIndex } from "../../../lib/search-index";
import { SEARCH_ENGINE_TO_SVGL } from "../../../lib/svgl-mapping";
import { faviconUrl } from "../../../lib/url";
import { cn } from "../../../lib/utils";
import { fetchAllSvgs } from "../../../services/svgl";
import { useSetupStore } from "../../../stores/setup-store";
import { SvgIcon } from "../../shared/svg-icon";
import { useAppearance } from "../appearance-provider";
import { GlassSurface } from "../toolbar/glass-surface";
import { searchAccess } from "./search-access";
import {
	createDestinationIndex,
	type SiteDestination,
} from "./search-destinations";
import { SearchResultIcon } from "./search-result-icon";
import {
	activeSearchIndex,
	buildSearchGroups,
	type SearchItem,
	type SearchScope,
} from "./search-results";
import {
	EMPTY_SUGGESTIONS,
	getSearchSuggestions,
	type SearchSuggestions,
} from "./search-suggestions";
import {
	buildTemplateSearchUrl,
	resolveSearchTemplate,
	type SearchTemplate,
	templateForDestination,
} from "./search-templates";
import { useSearchPosition } from "./use-search-position";
import {
	canRestoreSearchFocus,
	SEARCH_TRANSITION_MS,
	useSearchPresence,
} from "./use-search-presence";

/**
 * Exit fold geometry. The results sheet tucks back into the field bottom-to-top,
 * so its last visible sliver is the edge under the input.
 *
 * Why the mask only exists while the exit runs: per filter-effects-2 an element
 * with a `clip-path` other than `none` is a backdrop root, so a mask resting on
 * this chain blinds the panel's glass blur for as long as it is present. The
 * fold is therefore a WAAPI clip that is removed the moment the sheet lands —
 * at rest the panel has no mask at all. The negative insets leave the squircle
 * corners and the elevation shadow outside the clip while it runs.
 */
const FOLD_REVEALED = "inset(-58px -58px -58px -58px round 0px)";
const FOLD_TUCKED = "inset(-58px -58px 100% -58px round 0px)";

export interface UnifiedSearchHandle {
	focus: () => void;
	toggle: () => void;
}
interface UnifiedSearchProps {
	onNavigateFolder: (id: string) => void;
}
const SCOPES: { id: SearchScope; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "saved", label: "Saved" },
	{ id: "folders", label: "Folders" },
	{ id: "web", label: "Web" },
];

function displayHost(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return url;
	}
}

/** The destination a result row stands for, when it points at a site. */
function itemUrl(item: SearchItem | undefined): string | null {
	if (!item) return null;
	switch (item.type) {
		case "bookmark":
		case "quick-link":
			return item.data.url;
		case "url":
			return item.url;
		default:
			return null;
	}
}

export const UnifiedSearch = memo(
	forwardRef<UnifiedSearchHandle, UnifiedSearchProps>(function UnifiedSearch(
		{ onNavigateFolder },
		ref,
	) {
		const { isLiquid, resolvedDark, prefersContrastMore, cornerScale } =
			useAppearance();
		const fieldAppearance = {
			isLiquid,
			resolvedDark,
			prefersContrastMore,
			cornerScale,
		};
		const reduceMotion = useReducedMotion() ?? false;
		const search = useSetupStore((s) => s.settings.search);
		// Optional border beam (Appearance setting, default off). The lib has no
		// beam prop for its search field, so this gates our BorderBeam wrapper.
		const borderBeamEnabled = search.borderBeam ?? false;
		const updateSearch = useSetupStore((s) => s.updateSearch);
		const updateSettings = useSetupStore((s) => s.updateSettings);
		const { available } = searchAccess(search);
		const openInNewTab = useSetupStore((s) => s.settings.openInNewTab);
		const quickLinks = useSetupStore((s) => s.settings.quickLinks.items);
		const cards = useSetupStore((s) => s.cards);
		const folders = useSetupStore((s) => s.folders);
		const [query, setQuery] = useState("");
		const { phase, open, present, show, hide } = useSearchPresence();
		const revealRef = useRef<HTMLDivElement | null>(null);
		const [scope, setScope] = useState<SearchScope>("all");
		const [activeTemplate, setActiveTemplate] = useState<SearchTemplate | null>(
			null,
		);
		const [activeId, setActiveId] = useState<string | null>(null);
		const [catalogue, setCatalogue] = useState<SiteDestination[]>([]);
		const [response, setResponse] = useState<{
			query: string;
			engineId: string;
			values: SearchSuggestions;
		} | null>(null);
		const [logoFailedFor, setLogoFailedFor] = useState<string | null>(null);
		const anchorRef = useRef<HTMLDivElement>(null);
		const launcherRef = useRef<HTMLButtonElement>(null);
		const overlayRef = useRef<HTMLElement>(null);
		const inputRef = useRef<HTMLInputElement>(null);
		const listRef = useRef<HTMLDivElement>(null);
		const returnFocusRef = useRef<HTMLElement | null>(null);
		const restoreFocusRef = useRef(false);
		const wasPresent = useRef(false);
		// Width the collapsed launcher painted at, measured on open. The expanded
		// field grows out of it (beUI morphing search), so the morph starts from the
		// bar the user actually clicked.
		const seedWidthRef = useRef(0);
		const restoreFrameRef = useRef<number | null>(null);
		// The long-press that opens the bar's context menu ends in a click on
		// the launcher, which would open Search and focus the input (mobile
		// keyboard) right under the menu. While the menu gesture is settling,
		// the anchor swallows that one click; a short tap that never opened a
		// menu clears the flag on pointerup/close instead.
		const suppressLaunchRef = useRef(false);
		const suppressTimerRef = useRef<number | null>(null);
		const clearSuppressLater = useCallback(() => {
			if (suppressTimerRef.current !== null)
				window.clearTimeout(suppressTimerRef.current);
			suppressTimerRef.current = window.setTimeout(() => {
				suppressTimerRef.current = null;
				suppressLaunchRef.current = false;
			}, 350);
		}, []);
		const onSearchMenuOpenChange = useCallback(
			(next: boolean) => {
				if (next) {
					suppressLaunchRef.current = true;
					if (suppressTimerRef.current !== null) {
						window.clearTimeout(suppressTimerRef.current);
						suppressTimerRef.current = null;
					}
				} else {
					clearSuppressLater();
				}
			},
			[clearSuppressLater],
		);
		useEffect(
			() => () => {
				if (suppressTimerRef.current !== null)
					window.clearTimeout(suppressTimerRef.current);
			},
			[],
		);
		const focusVersionRef = useRef(0);
		const phaseRef = useRef(phase);
		phaseRef.current = phase;
		// Recede the home content while Search is open. A layout effect applies the
		// attribute in the same frame the panel mounts, so the blur never starts a
		// frame late, and the cleanup starts the return in the same frame the exit
		// begins — the recession shares the panel's 160ms clock instead of outliving
		// it. A plain effect applied it after paint, which read as a hitch at the
		// start and left the page blurred after the panel was gone.
		useLayoutEffect(() => {
			if (!open) return;
			const root = document.documentElement;
			root.dataset.searchReceding = "";
			return () => {
				delete root.dataset.searchReceding;
			};
		}, [open]);
		// The beam writes a CSS variable from a rAF loop for as long as it runs.
		// Starting it with the entrance put that main-thread work on the same frames
		// as the page recession; it waits until the morph has landed.
		const [beamReady, setBeamReady] = useState(false);
		useEffect(() => {
			if (!open || reduceMotion) {
				setBeamReady(false);
				return;
			}
			const timer = window.setTimeout(
				() => setBeamReady(true),
				SEARCH_TRANSITION_MS,
			);
			return () => window.clearTimeout(timer);
		}, [open, reduceMotion]);
		const beamActive = beamReady && open && !reduceMotion;
		// The shell (field + beam + recession) must paint on the tap frame; the
		// results list — index scan + row render over the whole library — fills
		// in one idle step later via a transition, never blocking first paint.
		const [resultsReady, setResultsReady] = useState(false);
		useEffect(() => {
			if (!open) {
				setResultsReady(false);
				return;
			}
			let cancelled = false;
			const warm = () => {
				if (!cancelled) startTransition(() => setResultsReady(true));
			};
			const idle = window.requestIdleCallback?.(warm, { timeout: 120 });
			const fallback =
				idle === undefined ? window.setTimeout(warm, 0) : undefined;
			return () => {
				cancelled = true;
				if (idle !== undefined) window.cancelIdleCallback?.(idle);
				if (fallback !== undefined) window.clearTimeout(fallback);
			};
		}, [open]);
		const cancelFocusReturn = useCallback(() => {
			restoreFocusRef.current = false;
			focusVersionRef.current += 1;
			if (restoreFrameRef.current !== null)
				cancelAnimationFrame(restoreFrameRef.current);
			restoreFrameRef.current = null;
		}, []);
		useEffect(() => cancelFocusReturn, [cancelFocusReturn]);
		useEffect(() => {
			const newerIntent = () => {
				if (phaseRef.current !== "open" && restoreFocusRef.current)
					cancelFocusReturn();
			};
			document.addEventListener("pointerdown", newerIntent, true);
			document.addEventListener("keydown", newerIntent, true);
			return () => {
				document.removeEventListener("pointerdown", newerIntent, true);
				document.removeEventListener("keydown", newerIntent, true);
			};
		}, [cancelFocusReturn]);
		const engine =
			SEARCH_ENGINES.find((item) => item.id === search.engine) ??
			SEARCH_ENGINES[0];
		const placeholder =
			search.placeholder.trim() || "Search saved pages or the web";
		const { svgXml, isLoading } = useSvgIcon(
			available && search.iconMode === "engine"
				? SEARCH_ENGINE_TO_SVGL[search.engine]
				: null,
		);
		const index = useMemo(
			() => createSearchIndex(cards, folders),
			[cards, folders],
		);
		const local = useMemo(() => index(query), [index, query]);
		const folderCounts = useMemo(() => {
			const counts = new Map<string, number>();
			for (const card of cards)
				counts.set(card.folderId, (counts.get(card.folderId) ?? 0) + 1);
			return counts;
		}, [cards]);
		const paths = useMemo(
			() =>
				new Map(
					folders.map((folder) => [
						folder.id,
						getBreadcrumb(folders, folder.id)
							.map((part) => part.name)
							.join(" / "),
					]),
				),
			[folders],
		);
		const findDestination = useMemo(
			() => createDestinationIndex(catalogue),
			[catalogue],
		);
		const destination = useMemo(
			() => findDestination(query),
			[findDestination, query],
		);
		const templateCandidate = activeTemplate
			? null
			: resolveSearchTemplate(query);
		const suggestions =
			response?.query === query && response.engineId === engine.id
				? response.values
				: EMPTY_SUGGESTIONS;
		const groups = useMemo(() => {
			if (activeTemplate) {
				const searchQuery = query.trim();
				return searchQuery
					? [
							{
								id: "site-search",
								label: activeTemplate.label,
								items: [
									{
										type: "web" as const,
										id: `site-search:${activeTemplate.id}`,
										query: searchQuery,
									},
								],
							},
						]
					: [];
			}
			return buildSearchGroups({
				query,
				scope,
				local,
				cards,
				folders,
				quickLinks,
				destination,
				suggestions: suggestions.queries,
				navigation: suggestions.navigation,
			});
		}, [
			activeTemplate,
			query,
			scope,
			local,
			cards,
			folders,
			quickLinks,
			destination,
			suggestions,
		]);
		const items = useMemo(
			() => groups.flatMap((group) => group.items),
			[groups],
		);
		const activeIndex = activeSearchIndex(items, activeId, !!query.trim());
		const activeItem = items[activeIndex];
		// Tab promotes the first option the list already shows. A typed domain or
		// provider keyword keeps its explicit template; otherwise the first row's
		// own destination decides, so "yout" + Tab recognizes YouTube instead of
		// requiring the exact alias.
		const tabTemplate = activeTemplate
			? null
			: (templateCandidate ??
				templateForDestination(itemUrl(items[0]) ?? "", query));
		const ink = isLiquid ? glassForeground() : "text-foreground";

		useSearchPosition(
			present,
			SEARCH_WIDTH_EXPANDED,
			anchorRef,
			overlayRef,
			search.enabled,
		);

		const openSearch = useCallback(() => {
			if (!available) return;
			if (!open)
				returnFocusRef.current =
					document.activeElement instanceof HTMLElement &&
					document.activeElement !== document.body
						? document.activeElement
						: null;
			cancelFocusReturn();
			// Measure while the launcher still paints; the expanded surface starts
			// from this width instead of snapping to the placement box.
			seedWidthRef.current =
				launcherRef.current
					?.closest<HTMLElement>(".ktab-search-field")
					?.getBoundingClientRect().width ?? 0;
			show();
			window.requestAnimationFrame(() => {
				inputRef.current?.focus({ preventScroll: true });
			});
		}, [open, available, show, cancelFocusReturn]);
		useLayoutEffect(() => {
			if (!open) return;
			const frame = window.requestAnimationFrame(() => {
				inputRef.current?.focus({ preventScroll: true });
			});
			return () => window.cancelAnimationFrame(frame);
		}, [open]);

		const close = useCallback(
			(restoreFocus = false, immediate = false) => {
				cancelFocusReturn();
				restoreFocusRef.current = restoreFocus;
				inputRef.current?.blur();
				hide(immediate);
			},
			[hide, cancelFocusReturn],
		);

		// Dismissing the on-screen keyboard (Android Back / swipe-down) does NOT
		// blur the input on mobile Chrome/Vivaldi, so without this the expanded
		// search is orphaned open over Home. iOS-style: keyboard dismissal is a
		// cancel — close fully (the presence cleanup clears the query).
		useEffect(() => {
			if (!open) return;
			if (!window.matchMedia("(pointer: coarse)").matches) return;
			const viewport = window.visualViewport;
			if (!viewport) return;
			const keyboardVisible = () => viewport.height < window.innerHeight - 120;
			let wasVisible = keyboardVisible();
			const onResize = () => {
				const visible = keyboardVisible();
				if (wasVisible && !visible) close(true);
				wasVisible = visible;
			};
			viewport.addEventListener("resize", onResize);
			return () => viewport.removeEventListener("resize", onResize);
		}, [open, close]);
		useImperativeHandle(
			ref,
			() => ({
				focus: openSearch,
				toggle: () => {
					if (open) close();
					else openSearch();
				},
			}),
			[open, close, openSearch],
		);
		useEffect(() => {
			if (present) {
				wasPresent.current = true;
				return;
			}
			if (!wasPresent.current) return;
			wasPresent.current = false;
			setQuery("");
			setScope("all");
			setActiveTemplate(null);
			setActiveId(null);
			setResponse(null);
			if (restoreFocusRef.current) {
				const trigger = returnFocusRef.current;
				const requestedVersion = focusVersionRef.current;
				restoreFrameRef.current = requestAnimationFrame(() => {
					restoreFrameRef.current = null;
					const active = document.activeElement;
					if (
						!restoreFocusRef.current ||
						!canRestoreSearchFocus(
							phaseRef.current,
							requestedVersion,
							focusVersionRef.current,
							!active ||
								active === document.body ||
								active === document.documentElement,
						)
					)
						return;
					if (trigger?.isConnected && trigger.getClientRects().length)
						trigger.focus({ preventScroll: true });
					else if (search.enabled)
						launcherRef.current?.focus({ preventScroll: true });
					else
						document
							.querySelector<HTMLButtonElement>("[data-compact-search-control]")
							?.focus({ preventScroll: true });
				});
			}
		}, [present, search.enabled]);

		useEffect(() => {
			if (!available) close(false, true);
		}, [available, close]);
		useEffect(() => {
			if (!present) return;
			const outside = (event: PointerEvent) => {
				const target = event.target;
				if (
					!(target instanceof Node) ||
					overlayRef.current?.contains(target) ||
					anchorRef.current?.contains(target) ||
					(target instanceof Element &&
						target.closest("[data-compact-search-control]"))
				)
					return;
				close();
			};
			document.addEventListener("pointerdown", outside);
			return () => {
				document.removeEventListener("pointerdown", outside);
			};
		}, [present, close]);
		// The fold belongs to the EXIT only. A clip-path anywhere in this chain is a
		// backdrop root (filter-effects-2), and one installed during the entrance
		// kept the panel's glass from picking up its backdrop until well after the
		// fold landed — the ~1s "the list has no blur yet" stall. Opening therefore
		// stays mask-free; closing tucks the sheet into the field, which is the only
		// moment the blur no longer matters.
		useLayoutEffect(() => {
			const node = revealRef.current;
			if (!node) return;
			if (open || reduceMotion) {
				node.style.clipPath = "";
				return;
			}
			node.style.clipPath = FOLD_REVEALED;
			const fold = node.animate(
				[{ clipPath: FOLD_REVEALED }, { clipPath: FOLD_TUCKED }],
				{ duration: DURATION.control * 1000, easing: EASE_OUT_CSS },
			);
			const land = () => {
				node.style.clipPath = FOLD_TUCKED;
			};
			fold.addEventListener("finish", land);
			return () => {
				fold.removeEventListener("finish", land);
				fold.cancel();
			};
		}, [open, reduceMotion]);
		useEffect(() => {
			if (!open || !available) return;
			let cancelled = false;
			// Reuse the icon catalogue's cache. No query is sent to this service.
			// The fetch waits for the morph to land: a response landing mid-animation
			// used to steal frames from the opening transition.
			const timer = window.setTimeout(() => {
				void fetchAllSvgs()
					.then((sites) => {
						if (!cancelled && Array.isArray(sites)) setCatalogue(sites);
					})
					.catch(() => {});
			}, SEARCH_TRANSITION_MS);
			return () => {
				cancelled = true;
				window.clearTimeout(timer);
			};
		}, [open, available]);
		useEffect(() => {
			if (!open || !available) return;
			setResponse(null);
			if (
				activeTemplate ||
				templateCandidate ||
				query.trim().length < 2 ||
				(scope !== "all" && scope !== "web")
			)
				return;
			const controller = new AbortController();
			const timer = window.setTimeout(() => {
				void getSearchSuggestions(engine, query, controller.signal).then(
					(values) => {
						if (!controller.signal.aborted)
							setResponse({ query, engineId: engine.id, values });
					},
				);
			}, 180);
			return () => {
				controller.abort();
				window.clearTimeout(timer);
			};
		}, [
			activeTemplate,
			templateCandidate,
			engine,
			open,
			query,
			scope,
			available,
		]);

		const navigate = useCallback(
			(url: string) => {
				window.open(
					url,
					openInNewTab ? "_blank" : "_self",
					"noopener,noreferrer",
				);
				close();
			},
			[openInNewTab, close],
		);
		const selectItem = (item: SearchItem) => {
			if (
				activeTemplate &&
				(item.type === "web" || item.type === "suggestion")
			) {
				navigate(buildTemplateSearchUrl(activeTemplate, item.query));
				return;
			}
			switch (item.type) {
				case "folder":
					onNavigateFolder(item.data.id);
					close();
					break;
				case "bookmark":
				case "quick-link":
					navigate(item.data.url);
					break;
				case "url":
					navigate(item.url);
					break;
				case "web":
				case "suggestion":
					navigate(
						engine.queryUrl.replace("%s", encodeURIComponent(item.query)),
					);
					break;
			}
		};
		/** One submit path for Enter, the form and the paper-plane button. */
		const submitActive = () => {
			if (activeItem) selectItem(activeItem);
		};
		const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
			if (event.nativeEvent.isComposing) return;
			if (
				event.key === "Tab" &&
				!event.shiftKey &&
				!event.altKey &&
				!event.ctrlKey &&
				!event.metaKey &&
				tabTemplate
			) {
				event.preventDefault();
				setActiveTemplate(tabTemplate);
				setQuery("");
				setActiveId(null);
				setResponse(null);
				return;
			}
			if (event.key === "Backspace" && activeTemplate && query === "") {
				event.preventDefault();
				setActiveTemplate(null);
				setScope("all");
				setActiveId(null);
				setResponse(null);
				return;
			}
			if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				close(true);
				return;
			}
			if (
				(event.key === "ArrowDown" || event.key === "ArrowUp") &&
				items.length
			) {
				event.preventDefault();
				const next =
					activeIndex < 0
						? event.key === "ArrowDown"
							? 0
							: items.length - 1
						: (activeIndex +
								(event.key === "ArrowDown" ? 1 : -1) +
								items.length) %
							items.length;
				setActiveId(items[next]?.id ?? null);
			} else if (event.key === "Enter") {
				event.preventDefault();
				submitActive();
			}
		};
		useLayoutEffect(() => {
			const list = listRef.current;
			if (!open || !list) return;
			if (!items[activeIndex]) {
				list.scrollTop = 0;
				return;
			}
			const active = list?.querySelector<HTMLElement>(
				`[data-search-index="${activeIndex}"]`,
			);
			if (!active) return;
			const viewport = list.getBoundingClientRect();
			const rect = active.getBoundingClientRect();
			if (rect.top < viewport.top) list.scrollTop -= viewport.top - rect.top;
			else if (rect.bottom > viewport.bottom)
				list.scrollTop += rect.bottom - viewport.bottom;
		}, [open, activeIndex, items]);

		if (!available) return null;
		const engineIcon =
			search.iconMode === "engine" && logoFailedFor !== search.engine;
		const icon =
			engineIcon && svgXml && !isLoading ? (
				<SvgIcon
					svgXml={svgXml}
					className="size-5 shrink-0"
					alt={engine.label}
				/>
			) : engineIcon ? (
				<img
					src={faviconUrl(engine.homepage)}
					alt=""
					className="size-5 shrink-0"
					onError={() => setLogoFailedFor(search.engine)}
				/>
			) : (
				<Icon name="search" size={20} aria-hidden="true" />
			);
		const describe = (item: SearchItem) => {
			switch (item.type) {
				case "bookmark":
					return {
						title: item.data.title || displayHost(item.data.url),
						detail: `${displayHost(item.data.url)}${paths.get(item.data.folderId) ? ` · ${paths.get(item.data.folderId)}` : ""}`,
						url: item.data.url,
						favicon: item.data.favicon,
						icon: "globe" as const,
					};
				case "quick-link":
					return {
						title: item.data.label,
						detail: displayHost(item.data.url),
						url: item.data.url,
						icon: "link" as const,
					};
				case "folder":
					return {
						title: item.data.name,
						detail: `${paths.get(item.data.parentId ?? "") || "Your folders"} · ${folderCounts.get(item.data.id) ?? 0} saved`,
						icon: "folder" as const,
					};
				case "url":
					return {
						title: item.title || `Open ${displayHost(item.url)}`,
						detail: item.title ? displayHost(item.url) : item.url,
						url: item.url,
						icon: "external-link" as const,
					};
				case "web":
					return {
						title: item.query,
						detail: activeTemplate
							? `Search ${activeTemplate.label}`
							: `Search with ${engine.label}`,
						icon: "search" as const,
					};
				case "suggestion":
					return {
						title: item.query,
						detail: engine.label,
						icon: "search" as const,
					};
			}
		};
		const menuItemClass = glassDropdownItem(isLiquid, resolvedDark, {
			pillOwned: true,
		});
		return (
			<div
				ref={anchorRef}
				hidden={!search.enabled}
				data-unified-search
				data-search-open={open ? "true" : "false"}
				className="ktab-search-anchor"
				style={
					{
						"--speed-dial-search-width": `${SEARCH_WIDTH_MIN}px`,
						width: "min(var(--speed-dial-search-width), 100%)",
					} as CSSProperties
				}
			>
				{/* The menu wraps the collapsed field INSIDE the anchor: the
				    anchor must stay a direct child of .speed-dial-search-anchor,
				    whose CSS keys layout/hiding off that exact relationship. */}
				<ContextMenu onOpenChange={onSearchMenuOpenChange}>
					<ContextMenuTrigger>
						<div
							data-local-context-menu
							onClickCapture={(event) => {
								if (!suppressLaunchRef.current) return;
								event.preventDefault();
								event.stopPropagation();
								suppressLaunchRef.current = false;
								if (suppressTimerRef.current !== null) {
									window.clearTimeout(suppressTimerRef.current);
									suppressTimerRef.current = null;
								}
							}}
							onPointerUp={clearSuppressLater}
						>
							<KtabSearchField
								{...fieldAppearance}
								mode="collapsed"
								hidden={present}
								placeholder={placeholder}
								icon={icon}
								expanded={open}
								launcherRef={launcherRef}
								onLauncherClick={openSearch}
								// The resting bar shows the same send action the expanded row does.
								// With no query there is nothing to submit yet, so it opens the field —
								// one glyph, one promise: this bar sends you somewhere.
								send={
									<button
										type="button"
										className="ktab-search-send"
										// Nothing typed yet: the bar shows the action but keeps the idle
										// face, so the accent mark means "there is something to send".
										data-idle="true"
										aria-label="Open search"
										onClick={openSearch}
									>
										<Icon name="arrow-up" size={16} aria-hidden="true" />
									</button>
								}
							/>
						</div>
					</ContextMenuTrigger>
					{present &&
						createPortal(
							<search
								ref={overlayRef}
								aria-label="Search"
								className={cn("ktab-search-overlay", ink)}
								data-search-overlay
								data-search-state={phase}
								style={
									{
										"--search-motion-duration": `${SEARCH_TRANSITION_MS}ms`,
										// Seed for the entrance only: @starting-style reads it, so the
										// field and its beam unfold from the launcher's width.
										"--search-seed-width": seedWidthRef.current
											? `${Math.round(seedWidthRef.current)}px`
											: "100%",
									} as CSSProperties
								}
								aria-hidden={!open}
								inert={!open}
								data-local-context-menu
								onKeyDown={(event) => {
									if (event.nativeEvent.isComposing) return;
									if (event.key === "Escape") {
										event.preventDefault();
										event.stopPropagation();
										close(true);
									}
								}}
								onBlurCapture={(event) => {
									if (
										event.relatedTarget instanceof Node &&
										!event.currentTarget.contains(event.relatedTarget) &&
										!(
											event.relatedTarget instanceof Element &&
											event.relatedTarget.closest(
												"[data-compact-search-control]",
											)
										)
									)
										close();
								}}
							>
								<KtabSearchField
									{...fieldAppearance}
									mode="expanded"
									value={query}
									onChange={(next) => {
										setQuery(next);
										setActiveId(null);
									}}
									placeholder={
										activeTemplate
											? `Search ${activeTemplate.label}`
											: placeholder
									}
									icon={icon}
									inputRef={inputRef}
									inputProps={{
										"aria-label": activeTemplate
											? `Search ${activeTemplate.label}`
											: "Search saved pages or the web",
										"aria-expanded": open,
										"aria-controls": "ktab-search-results",
										"aria-activedescendant": activeItem
											? `ktab-search-option-${activeIndex}`
											: undefined,
										"aria-autocomplete": "list",
										"aria-describedby": !items.length
											? "ktab-search-empty-help"
											: undefined,
									}}
									onInputKeyDown={handleKeyDown}
									onSubmit={(event) => {
										event.preventDefault();
										submitActive();
									}}
									badge={
										activeTemplate ? (
											<button
												type="button"
												className={cn(
													"ktab-search-template-badge",
													ktabShape("pill"),
												)}
												aria-label={`Remove ${activeTemplate.label} search`}
												title={`Remove ${activeTemplate.label} search`}
												onClick={() => {
													setActiveTemplate(null);
													setQuery("");
													setScope("all");
													setActiveId(null);
													setResponse(null);
													inputRef.current?.focus({ preventScroll: true });
												}}
											>
												<span>{activeTemplate.label}</span>
												<Icon name="x" size={12} aria-hidden="true" />
											</button>
										) : undefined
									}
									// The trailing edge holds one action: clear, then the paper-plane
									// send. No close button — Escape, the resting bar behind the
									// overlay and a pointer press outside all already dismiss the
									// search, and an X beside an empty field only competed with them.
									dismiss={
										query ? (
											<button
												type="button"
												aria-label="Clear search"
												className="ktab-search-dismiss"
												onClick={() => {
													setQuery("");
													setActiveId(null);
													inputRef.current?.focus({ preventScroll: true });
												}}
											>
												<Icon name="x" size={16} />
											</button>
										) : undefined
									}
									send={
										<button
											type="button"
											className="ktab-search-send"
											aria-label={
												activeTemplate
													? `Search ${activeTemplate.label}`
													: "Search"
											}
											title={
												activeTemplate
													? `Search ${activeTemplate.label}`
													: "Search"
											}
											disabled={!activeItem}
											onClick={submitActive}
										>
											{/* Composer-reference glyph: plain up arrow. */}
											<Icon name="arrow-up" size={16} aria-hidden="true" />
										</button>
									}
									fieldWrapper={(node) =>
										borderBeamEnabled ? (
											<BorderBeam
												size="md"
												colorVariant="colorful"
												theme={resolvedDark ? "dark" : "light"}
												strength={resolvedDark ? 1 : 1.25}
												brightness={resolvedDark ? 1.6 : 1.75}
												glowSize={1.1}
												duration={6}
												active={beamActive}
												// The beam wrapper IS the field's contour: it carries the same
												// corner role as the surface inside, in all three tiers, so its
												// overflow cut can never disagree with the field (a radius-less
												// wrapper squared the ring off at the sides and let the round
												// field cut the beam's ends).
												className={cn(
													"ktab-search-beam",
													ktabShape("searchCollapsed"),
												)}
												// The package clips every light layer with
												// `inset(0 round R)`, whose corner is ALWAYS a circle,
												// and paints the ring with its own radius. kTab's field
												// is a squircle (or a capsule in Rounded), so a circular
												// clip draws a second, rounder outline right beside the
												// field's edge - the "two inputs" the bar showed in Soft
												// and Discreet. Its own rules outrank plain overrides, so
												// the clip goes away with !important, and the layers take
												// the wrapper's geometry instead: now the ring, the halo
												// and the bloom all trace the field's contour.
												css={`[data-beam="{id}"]::after, [data-beam="{id}"]::before, [data-beam="{id}"] [data-beam-bloom] { clip-path: none !important; border-radius: inherit !important; corner-shape: inherit; }`}
											>
												{node}
											</BorderBeam>
										) : (
											// Round 4: the morph wrapper is UNCONDITIONAL. Before the glass
											// swap the expanded field unfolded from the launcher's measured
											// width through this element's width transition (@starting-style
											// seed -> 100%, and back to the seed on close). Leaving BorderBeam
											// off by default must not remove the morph itself — when the
											// optional beam is off this plain div carries the exact same
											// `.ktab-search-beam` contour + width transition without lights.
											<div
												className={cn(
													"ktab-search-beam",
													ktabShape("searchCollapsed"),
												)}
											>
												{node}
											</div>
										)
									}
								/>
								{/* beUI morphing-search: the panel is a sheet that tucks back into the
							field. The entrance is the glass settling on one shared clock
							with the exit (160ms ease-out, no mask, so the blur is live
							from the first frame); the exit adds the fold, which lives in
							the WAAPI effect above. The overlay stays mounted for
							SEARCH_EXIT_MS, so the fold finishes in place instead of being
							cut off mid-flight. */}
								<motion.div
									ref={revealRef}
									className="ktab-search-results-reveal"
									initial="closed"
									animate={open ? "open" : "closed"}
									variants={{
										open: { y: 0 },
										closed: { y: -6 },
									}}
									transition={
										// One clock, one curve: an entrance that settles on a spring
										// reached its shape faster than the exit, which read as "opens
										// quickly, closes smoothly". Both directions now share the
										// field's own 160ms ease-out.
										reduceMotion
											? { duration: 0 }
											: { duration: DURATION.control, ease: EASE.out }
									}
									style={{ transformOrigin: "top center" }}
								>
									<GlassSurface
										variant="search"
										shape="searchResults"
										className="ktab-search-results-panel"
									>
										{!activeTemplate && (
											<fieldset
												className="ktab-search-scopes"
												aria-label="Search in"
											>
												{SCOPES.map((filter) => (
													<button
														type="button"
														key={filter.id}
														aria-pressed={scope === filter.id}
														className={cn(
															"ktab-search-scope",
															ktabShape("pill"),
														)}
														onClick={() => {
															setScope(filter.id);
															setActiveId(null);
															inputRef.current?.focus({ preventScroll: true });
														}}
													>
														{filter.label}
													</button>
												))}
											</fieldset>
										)}
										<div ref={listRef} className="ktab-search-results-list">
											{resultsReady && (
												<>
													{/* One flat listbox: the shared-layout pill IS the selection surface,
								   so rows must be direct children for a single pill to slide between
								   them — including across what used to be group boundaries. Origin
								   stays legible through the scope tabs and each row detail line. */}
													<SharedLayoutBg
														id="ktab-search-results"
														role="listbox"
														aria-label="Search results"
														// The pill bleeds into each row's own 12px padding, never past it:
														// with the list's lateral step, the highlight keeps a gap from the
														// panel edge instead of touching it.
														inset={6}
														activeKey={activeItem?.id ?? null}
														pillClassName={cn(
															// Same quiet row radius as the lib menus
															// (menuControl) so the highlight never reads as a
															// nested card inside the frosted panel.
															ktabShape("menuControl"),
															"ktab-search-option-pill",
														)}
													>
														{items.map((item, index) => {
															const selected = index === activeIndex;
															const content = describe(item);
															return (
																<div key={item.id}>
																	<button
																		type="button"
																		role="option"
																		aria-selected={selected}
																		tabIndex={-1}
																		id={`ktab-search-option-${index}`}
																		data-search-index={index}
																		className={cn(
																			"ktab-search-option",
																			ktabShape("menuControl"),
																		)}
																		onMouseEnter={() => setActiveId(item.id)}
																		onPointerDown={(event) => {
																			if (event.pointerType === "mouse")
																				event.preventDefault();
																		}}
																		onClick={() => selectItem(item)}
																	>
																		<SearchResultIcon
																			url={content.url}
																			favicon={content.favicon}
																			icon={content.icon}
																		/>
																		<span className="ktab-search-result-copy">
																			<span>{content.title}</span>
																			<small>{content.detail}</small>
																		</span>
																		<Icon
																			name={
																				item.type === "folder"
																					? "chevron-right"
																					: "external-link"
																			}
																			size={15}
																			aria-hidden="true"
																			className="ktab-search-row-action"
																		/>
																	</button>
																</div>
															);
														})}
													</SharedLayoutBg>
													{!items.length && (
														<div className="ktab-search-empty">
															<Icon
																name="search"
																size={22}
																aria-hidden="true"
															/>
															<p role="status">
																{activeTemplate
																	? `Search on ${activeTemplate.label}`
																	: query.trim()
																		? `No ${scope === "folders" ? "folders" : "saved pages"} found`
																		: scope === "web"
																			? `Search with ${engine.label}`
																			: "Your library starts here"}
															</p>
															<span id="ktab-search-empty-help">
																{activeTemplate
																	? "Type a query and press Enter to search this site."
																	: query.trim()
																		? "Try a shorter name, a website, or search the web."
																		: scope === "web"
																			? "Type a question, a search, or a website address."
																			: "Save a page or add a folder to find it here."}
															</span>
															{query.trim() && (
																<button
																	type="button"
																	onClick={() => {
																		setScope("web");
																		setActiveId(null);
																		inputRef.current?.focus();
																	}}
																>
																	Search the web instead
																	<Icon name="external-link" size={14} />
																</button>
															)}
														</div>
													)}
												</>
											)}
										</div>
										{/* No footer copy: the send button already names the action, and a
							    visible "Open ↵" was a second, competing submit. The result
							    count stays for assistive tech as a polite live region. */}
										<span role="status" aria-live="polite" className="sr-only">
											{activeTemplate
												? `Search ${activeTemplate.label}`
												: query.trim()
													? `${items.length} ${items.length === 1 ? "result" : "results"}`
													: ""}
										</span>
									</GlassSurface>
								</motion.div>
							</search>,
							document.body,
						)}
					{/* Quick settings for the bar itself, on the collapsed/stuck bar
				    only: the expanded overlay keeps its own typing/selection
				    gestures, and menu taps there would read as outside presses
				    that close Search. Every item writes a setting the Settings
				    search pane already owns; placeholder text stays there (it
				    needs a text field, not a menu row). */}
					<ContextMenuContent
						ariaLabel="Search options"
						className={cn(glassMenu(isLiquid, resolvedDark), "squircle")}
					>
						<ContextMenuSub>
							<ContextMenuSubTrigger className={menuItemClass}>
								<Icon name="compass" size={14} aria-hidden="true" />
								Search engine
							</ContextMenuSubTrigger>
							<ContextMenuSubContent
								ariaLabel="Search engine"
								className={cn(glassMenu(isLiquid, resolvedDark), "squircle")}
							>
								<ContextMenuRadioGroup
									value={search.engine}
									onValueChange={(value) => updateSearch({ engine: value })}
								>
									{SEARCH_ENGINES.map((item) => (
										<ContextMenuRadioItem
											key={item.id}
											value={item.id}
											className={menuItemClass}
										>
											{item.label}
										</ContextMenuRadioItem>
									))}
								</ContextMenuRadioGroup>
							</ContextMenuSubContent>
						</ContextMenuSub>
						<ContextMenuSub>
							<ContextMenuSubTrigger className={menuItemClass}>
								<Icon name="sparkles" size={14} aria-hidden="true" />
								Icon
							</ContextMenuSubTrigger>
							<ContextMenuSubContent
								ariaLabel="Icon"
								className={cn(glassMenu(isLiquid, resolvedDark), "squircle")}
							>
								<ContextMenuRadioGroup
									value={search.iconMode}
									onValueChange={(value) =>
										updateSearch({
											iconMode: value as typeof search.iconMode,
										})
									}
								>
									<ContextMenuRadioItem
										value="search"
										className={menuItemClass}
									>
										Magnifier
									</ContextMenuRadioItem>
									<ContextMenuRadioItem
										value="engine"
										className={menuItemClass}
									>
										Engine logo
									</ContextMenuRadioItem>
								</ContextMenuRadioGroup>
							</ContextMenuSubContent>
						</ContextMenuSub>
						<ContextMenuSeparator />
						<ContextMenuCheckboxItem
							className={menuItemClass}
							checked={search.enabled}
							onCheckedChange={(checked) => updateSearch({ enabled: checked })}
						>
							Search bar
						</ContextMenuCheckboxItem>
						<ContextMenuCheckboxItem
							className={menuItemClass}
							checked={search.quickAccessEnabled}
							onCheckedChange={(checked) =>
								updateSearch({ quickAccessEnabled: checked })
							}
						>
							Toolbar &amp; shortcut
						</ContextMenuCheckboxItem>
						<ContextMenuCheckboxItem
							className={menuItemClass}
							checked={openInNewTab}
							onCheckedChange={(checked) =>
								updateSettings({ openInNewTab: checked })
							}
						>
							Open in new tab
						</ContextMenuCheckboxItem>
					</ContextMenuContent>
				</ContextMenu>
			</div>
		);
	}),
);
