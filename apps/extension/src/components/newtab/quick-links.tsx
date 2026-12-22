import {
	Carousel,
	type CarouselApi,
	CarouselContent,
	CarouselItem,
	useCarouselApi,
} from "@ktab/ui/components/carousel";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@ktab/ui/components/motion/context-menu";
import { Icon } from "@ktab/ui/icons/icon";
import {
	glassDropdownItem,
	glassFocusRing,
	glassMenu,
} from "@ktab/ui/product/glass";
import {
	hapticTick,
	ITEM_DRAG_INTENT_PX,
} from "@ktab/ui/lib/touch";
import { useReducedMotion } from "motion/react";
import {
	memo,
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { hoverEffectParts } from "../../lib/hover-effect";
import {
	armLinkOpenFallback,
	openLinkWithMode,
	resolveLinkOpen,
} from "../../lib/link-open-mode";
import { faviconUrl } from "../../lib/url";
import { cn } from "../../lib/utils";
import { useSetupStore } from "../../stores/setup-store";
import type { LinkOpenMode, QuickLink } from "../../types";
import { useAppearance } from "./appearance-provider";
import { DialHoverVeil } from "./dial-hover-veil";
import { ICON_MODE_SURFACE_CLASS, IconModeTile } from "./icon-mode-tile";
import { QuickLinkEditorDialog } from "./quick-link-editor-dialog";

/**
 * Small launch rail between the hero and bookmark grid. Every item uses the
 * Icon mode tile primitive and the same local context-menu contract as cards.
 *
 * One mechanism at every width: the shared Embla carousel, set free
 * (`dragFree`, no mandatory snap) so a sideways drag scrolls at the
 * finger's pace and stops where the finger stops. A measured-width tier
 * switch used to remount the rail between a plain scroller and Embla
 * mid-resize; one engine everywhere removes that hitch and the second
 * scroll implementation with it.
 *
 * Embla suppresses native dragstart on its viewport, so in-rail HTML5
 * reorder cannot coexist with it: reordering quick links lives in the
 * Settings list (vertical drag), the rail is purely a launcher + scroller.
 * A chip's long-press menu disables Embla dragging while open, so the
 * finger that opened the menu never scrolls the rail underneath it.
 */
function QuickLinksImpl() {
	const { isLiquid, resolvedDark } = useAppearance();
	const quickLinks = useSetupStore((state) => state.settings.quickLinks);
	const openInNewTab = useSetupStore((state) => state.settings.openInNewTab);
	const linkOpenMode = useSetupStore((state) => state.settings.linkOpenMode);
	const updateQuickLink = useSetupStore((state) => state.updateQuickLink);
	const removeQuickLink = useSetupStore((state) => state.removeQuickLink);
	const addQuickLink = useSetupStore((state) => state.addQuickLink);
	const moveQuickLink = useSetupStore((state) => state.moveQuickLink);
	const updateQuickLinks = useSetupStore(
		(state) => state.updateQuickLinks,
	);
	const [reorderAnnouncement, setReorderAnnouncement] = useState("");
	const [editor, setEditor] = useState<{ link: QuickLink | null } | null>(null);
	const hoverParts = hoverEffectParts(
		useSetupStore((s) => s.settings.hoverEffect),
	);
	if (!quickLinks.enabled) return null;

	function openLink(link: QuickLink) {
		openLinkWithMode(linkOpenMode, link.url, openInNewTab, (url, target) => {
			if (target === "_blank") {
				window.open(url, "_blank", "noopener,noreferrer");
			} else {
				window.location.assign(url);
			}
		});
	}

	const chips = quickLinks.items.map((link) => ({
		id: link.id,
		node: (
			<QuickLinkChip
				link={link}
				openInNewTab={openInNewTab}
				linkOpenMode={linkOpenMode}
				isLiquid={isLiquid}
				resolvedDark={resolvedDark}
				onEdit={() => setEditor({ link })}
				onAdd={() => setEditor({ link: null })}
				onRemove={() => removeQuickLink(link.id)}
				onOpen={() => openLink(link)}
				onReorder={(fromId, toId, position) =>
					moveQuickLink(fromId, toId, position)
				}
				onReorderEnd={() => setReorderAnnouncement("Quick link order updated.")}
				getOrderSnapshot={() =>
					useSetupStore.getState().settings.quickLinks.items
				}
				onRestoreOrder={(snapshot) => updateQuickLinks({ items: snapshot })}
			/>
		),
	}));

	return (
		<>
			<nav
				aria-label="Quick links"
				className="speed-dial-quick-links"
				data-quick-links="true"
			>
				<div className="relative min-w-0 max-w-full">
					{/* The same shared Home hover frame the bookmark grid uses,
					    mounted outside the scroll row so its coordinates stay
					    viewport-true while the rail scrolls. */}
					{hoverParts.selection ? (
						<DialHoverVeil resetKey="quick-links" />
					) : null}
					<QuickLinksCarousel chips={chips} />
				</div>
				<span className="sr-only" aria-live="polite">
					{reorderAnnouncement}
				</span>
			</nav>

			<QuickLinkEditorDialog
				open={editor !== null}
				link={editor?.link ?? null}
				isLiquid={isLiquid}
				onOpenChange={(open) => {
					if (!open) setEditor(null);
				}}
				onSave={(changes) => {
					if (editor?.link) updateQuickLink(editor.link.id, changes);
					else addQuickLink(changes);
				}}
			/>
		</>
	);
}

/** Memoized: pager commits and folder changes must not re-render the rail. */
export const QuickLinks = memo(QuickLinksImpl);

/**
 * The rail at every width: free scroll dragged by the finger (`dragFree`,
 * no snap obligation), and every chip still reaches the keyboard. Tab
 * lands on a chip and the rail steps to it, so focus can never sit on a
 * chip that is out of view.
 */
function QuickLinksCarousel({
	chips,
}: {
	chips: { id: string; node: ReactNode }[];
}) {
	const reduceMotion = useReducedMotion();
	const [api, setApi] = useState<CarouselApi>(undefined);
	// Keyboard-only reveal: touch focus (tap/long-press landing on a chip)
	// must never scroll the rail by itself — that was the "carousel scrolls
	// on its own when I long-press" defect. Only a recent Tab press counts.
	const lastTabAtRef = useRef(0);
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Tab") lastTabAtRef.current = performance.now();
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, []);
	const revealFocused = useCallback(
		(index: number) => {
			if (performance.now() - lastTabAtRef.current > 1000) return;
			api?.scrollTo(index, Boolean(reduceMotion));
		},
		[api, reduceMotion],
	);

	return (
		<Carousel
			opts={{
				align: "start",
				// Keep the first and last chip flush with the rail's own gutter
				// instead of centering them with dead space on both sides.
				containScroll: "trimSnaps",
				// A carousel in a vertical page must never join the vertical
				// gesture: embla only ever reads the horizontal axis it owns.
				axis: "x",
				// Free scroll: the rail stops where the finger stops instead of
				// snapping to the next chip. `containScroll: "trimSnaps"` above
				// still only trims the end snaps' empty space.
				dragFree: true,
				skipSnaps: true,
				// Focus reveal is ours (keyboard-gated above); Embla's own
				// focus scrolling would double-step the rail.
				watchFocus: false,
			}}
			setApi={setApi}
			className="min-w-0 max-w-full"
		>
			<CarouselContent className="gap-2 px-1 py-1.5">
				{chips.map((chip, index) => (
					<CarouselItem
						key={chip.id}
						onFocusCapture={() => revealFocused(index)}
					>
						{chip.node}
					</CarouselItem>
				))}
			</CarouselContent>
		</Carousel>
	);
}

interface QuickLinkChipProps {
	link: QuickLink;
	openInNewTab: boolean;
	linkOpenMode: LinkOpenMode;
	isLiquid: boolean;
	resolvedDark: boolean;
	onOpen: () => void;
	onEdit: () => void;
	onAdd: () => void;
	onRemove: () => void;
	/** Touch DnD: live reorder while dragging (single chip). */
	onReorder: (
		fromId: string,
		toId: string,
		position: "before" | "after",
	) => void;
	onReorderEnd: () => void;
	getOrderSnapshot: () => QuickLink[];
	onRestoreOrder: (snapshot: QuickLink[]) => void;
}

const CHIP_LOCK_MS = 180;
const CHIP_LIFT_MS = 300;
const CHIP_EDGE_PX = 56;

/**
 * One chip: the tile and its context menu. While the menu is open the
 * carousel's drag is disabled — the finger that long-pressed the menu
 * must never scroll the rail underneath it (touch arbitration, see
 * @ktab/ui/lib/touch).
 */
function QuickLinkChip({
	link,
	openInNewTab,
	linkOpenMode,
	isLiquid,
	resolvedDark,
	onOpen,
	onEdit,
	onAdd,
	onRemove,
	onReorder,
	onReorderEnd,
	getOrderSnapshot,
	onRestoreOrder,
}: QuickLinkChipProps) {
	const emblaApi = useCarouselApi();
	const [menuOpen, setMenuOpen] = useState(false);
	const pressRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		anchor: HTMLElement;
		lockTimer: number | null;
		liftTimer: number | null;
		scrollFrame: number | null;
		lastScrollAt: number;
		lifted: boolean;
		dragging: boolean;
		snapshot: QuickLink[] | null;
		lastStamp: string;
	} | null>(null);
	const callbacksRef = useRef({ onReorder, onReorderEnd, getOrderSnapshot, onRestoreOrder });
	callbacksRef.current = {
		onReorder,
		onReorderEnd,
		getOrderSnapshot,
		onRestoreOrder,
	};

	// Embla 8 drags on touch events; a synthetic non-cancelable touchmove
	// on its root makes its handler end the drag in place (zero force when
	// the finger is stationary) — the lock that lets a hold become a menu
	// or a lift instead of a rail scroll.
	const cancelEmblaDrag = useCallback(() => {
		try {
			emblaApi
				?.rootNode()
				.dispatchEvent(
					new TouchEvent("touchmove", { cancelable: false, bubbles: true }),
				);
		} catch {
			// Synthetic touch events are best-effort across engines.
		}
	}, [emblaApi]);

	const finishPress = useCallback(
		(mode: "settle" | "cancel" | "abort") => {
			const press = pressRef.current;
			pressRef.current = null;
			if (!press) return;
			if (press.lockTimer !== null) window.clearTimeout(press.lockTimer);
			if (press.liftTimer !== null) window.clearTimeout(press.liftTimer);
			if (press.scrollFrame !== null) cancelAnimationFrame(press.scrollFrame);
			window.removeEventListener("pointermove", onPressMove);
			window.removeEventListener("pointerup", onPressUp);
			window.removeEventListener("pointercancel", onPressCancel);
			if (mode === "cancel" && press.dragging && press.snapshot) {
				callbacksRef.current.onRestoreOrder(press.snapshot);
			}
			if (press.lifted) {
				press.anchor.style.transition =
					"transform 180ms cubic-bezier(0.16, 1, 0.3, 1)";
				press.anchor.style.transform = "";
				press.anchor.style.pointerEvents = "";
				window.setTimeout(() => {
					press.anchor.style.transition = "";
				}, 200);
			}
			if (mode === "settle" && press.dragging) {
				callbacksRef.current.onReorderEnd();
			}
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[],
	);

	const hitTestChip = useCallback(
		(press: NonNullable<typeof pressRef.current>, x: number, y: number) => {
			const hit = document
				.elementFromPoint(x, y)
				?.closest<HTMLElement>("[data-quick-link-id]");
			const targetId = hit?.dataset.quickLinkId;
			if (!hit || !targetId || targetId === link.id) return;
			const rect = hit.getBoundingClientRect();
			const position = x < rect.left + rect.width / 2 ? "before" : "after";
			const stamp = `${targetId}|${position}`;
			if (stamp === press.lastStamp) return;
			press.lastStamp = stamp;
			// No-op writes (already immediately before/after the target)
			// churn the store and shift the Embla track under the finger.
			const order = callbacksRef.current.getOrderSnapshot();
			const selfIdx = order.findIndex((l) => l.id === link.id);
			const targetIdx = order.findIndex((l) => l.id === targetId);
			if (
				selfIdx >= 0 &&
				targetIdx >= 0 &&
				((position === "before" && targetIdx === selfIdx + 1) ||
					(position === "after" && targetIdx === selfIdx - 1))
			) {
				return;
			}
			callbacksRef.current.onReorder(link.id, targetId, position);
			press.snapshot = callbacksRef.current.getOrderSnapshot();
		},
		[link.id],
	);

	const autoscrollTick = useCallback(() => {
		const press = pressRef.current;
		if (!press?.dragging) return;
		press.scrollFrame = null;
		const root = emblaApi?.rootNode();
		if (root) {
			const rect = root.getBoundingClientRect();
			const now = performance.now();
			if (now - press.lastScrollAt > 170) {
				const last = (press as { lastX?: number }).lastX ?? press.startX;
				if (last > rect.right - CHIP_EDGE_PX) {
					emblaApi?.scrollNext();
					press.lastScrollAt = now;
				} else if (last < rect.left + CHIP_EDGE_PX) {
					emblaApi?.scrollPrev();
					press.lastScrollAt = now;
				}
			}
		}
		press.scrollFrame = requestAnimationFrame(autoscrollTick);
	}, [emblaApi]);

	function onPressMove(event: PointerEvent) {
		const press = pressRef.current;
		if (!press || event.pointerId !== press.pointerId) return;
		(press as { lastX?: number }).lastX = event.clientX;
		const deltaX = event.clientX - press.startX;
		const deltaY = event.clientY - press.startY;
		const travel = Math.hypot(deltaX, deltaY);
		if (!press.lifted) {
			// Moved before lift: the rail scroll owns this touch.
			if (travel > ITEM_DRAG_INTENT_PX) finishPress("abort");
			return;
		}
		if (travel <= ITEM_DRAG_INTENT_PX) return;
		if (!press.dragging) {
			press.dragging = true;
			// A menu opened during the hold closes the moment dragging starts.
			document
				.querySelector<HTMLElement>(
					"[data-context-menu-portal] [data-context-menu-item]",
				)
				?.dispatchEvent(
					new KeyboardEvent("keydown", {
						key: "Escape",
						bubbles: true,
						cancelable: true,
					}),
				);
			if (press.scrollFrame === null) {
				press.scrollFrame = requestAnimationFrame(autoscrollTick);
			}
		}
		press.anchor.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0) scale(1.04)`;
		hitTestChip(press, event.clientX, event.clientY);
	}

	function onPressUp(event: PointerEvent) {
		const press = pressRef.current;
		if (!press || event.pointerId !== press.pointerId) return;
		const wasLifted = press.lifted;
		finishPress(press.dragging ? "settle" : "abort");
		if (wasLifted) {
			const swallow = (click: MouseEvent) => {
				click.preventDefault();
				click.stopPropagation();
			};
			window.addEventListener("click", swallow, {
				capture: true,
				once: true,
			});
			window.setTimeout(
				() => window.removeEventListener("click", swallow, { capture: true }),
				700,
			);
		}
	}

	function onPressCancel(event: PointerEvent) {
		if (pressRef.current?.pointerId === event.pointerId) finishPress("cancel");
	}

	const onChipPointerDown = (event: React.PointerEvent<HTMLElement>) => {
		if (event.pointerType !== "touch" || !event.isPrimary) return;
		if (pressRef.current) return;
		const press = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			anchor: event.currentTarget,
			lockTimer: null as number | null,
			liftTimer: null as number | null,
			scrollFrame: null as number | null,
			lastScrollAt: 0,
			lifted: false,
			dragging: false,
			snapshot: null as QuickLink[] | null,
			lastStamp: "",
		};
		pressRef.current = press;
		window.addEventListener("pointermove", onPressMove);
		window.addEventListener("pointerup", onPressUp);
		window.addEventListener("pointercancel", onPressCancel);
		// Hold lock: stationary press stops Embla before the menu/lift tiers.
		press.lockTimer = window.setTimeout(() => {
			press.lockTimer = null;
			if (pressRef.current === press) cancelEmblaDrag();
		}, CHIP_LOCK_MS);
		press.liftTimer = window.setTimeout(() => {
			press.liftTimer = null;
			if (pressRef.current !== press) return;
			press.lifted = true;
			hapticTick(8);
			press.snapshot = callbacksRef.current.getOrderSnapshot();
			press.anchor.style.transform = "scale(1.04)";
			// The dragged chip must not hit-test itself (elementFromPoint
			// would always resolve to it and reorder would never fire).
			press.anchor.style.pointerEvents = "none";
		}, CHIP_LIFT_MS);
	};

	useEffect(
		() => () => {
			finishPress("abort");
		},
		[finishPress],
	);
	useEffect(() => {
		if (!menuOpen) return;
		// Embla 8 has no public drag lock; pointer lockout on its root is the
		// same guarantee (the menu portal lives outside the carousel, and a
		// press elsewhere still closes the menu via the window listener).
		const root = emblaApi?.rootNode();
		if (!root) return;
		const previous = root.style.pointerEvents;
		root.style.pointerEvents = "none";
		return () => {
			root.style.pointerEvents = previous;
		};
	}, [emblaApi, menuOpen]);
	// Mobile app-vs-browser choice: native anchor navigation on the
	// resolved href (the rail's own press/drag click-swallow still runs
	// first, in capture); a forced intent only arms the fallback.
	const resolvedLink = resolveLinkOpen(
		linkOpenMode,
		link.url,
		typeof navigator !== "undefined" ? navigator.userAgent : "",
	);
	return (
		<ContextMenu onOpenChange={setMenuOpen}>
			<ContextMenuTrigger>
				<a
					onPointerDown={onChipPointerDown}
					onClick={() =>
						armLinkOpenFallback(resolvedLink, (url) => {
							if (openInNewTab) {
								window.open(url, "_blank", "noopener,noreferrer");
							} else {
								window.location.assign(url);
							}
						})
					}
					data-local-context-menu
					data-hover-tile=""
					href={resolvedLink.href}
					target={openInNewTab ? "_blank" : "_self"}
					rel={openInNewTab ? "noopener noreferrer" : undefined}
					aria-label={link.label}
					title={link.label}
					data-quick-link-id={link.id}
					className={cn(
						"quick-link-icon dial-cell",
						ICON_MODE_SURFACE_CLASS,
						glassFocusRing(isLiquid),
					)}
				>
					<IconModeTile
						url={link.url}
						favicon={faviconUrl(link.url)}
						label={link.label}
						showLabel
					/>
				</a>
			</ContextMenuTrigger>

			<ContextMenuContent className={glassMenu(isLiquid, resolvedDark)}>
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					onSelect={onOpen}
				>
					<Icon name="globe" size={14} />
					Open link
				</ContextMenuItem>
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					onSelect={onEdit}
				>
					<Icon name="pencil" size={14} />
					Edit link
				</ContextMenuItem>
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					onSelect={onAdd}
				>
					<Icon name="plus" size={14} />
					Add Quick Link
				</ContextMenuItem>
				<ContextMenuSeparator />
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					tone="destructive"
					onSelect={onRemove}
				>
					<Icon name="trash" size={14} />
					Remove from Quick Links
				</ContextMenuItem>
			</ContextMenuContent>
		</ContextMenu>
	);
}
