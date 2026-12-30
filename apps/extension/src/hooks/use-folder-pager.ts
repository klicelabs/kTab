import { belowBreakpointQuery } from "@ktab/ui/lib/breakpoints";
import { EASE_OUT_CSS } from "@ktab/ui/lib/ease";
import { type RefObject, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getActiveDrag } from "../lib/dnd";
import {
	FOLDER_SWIPE_COMMIT_FRACTION,
	type FolderSwipeDirection,
	folderSwipeDragOffset,
	folderSwipeIntent,
	isFolderSwipeBlockedStart,
	neighborRootId,
	type SwipeSample,
	shouldCommitSwipe,
	swipeVelocityX,
} from "../lib/folder-swipe";
import { settingsMotionStore } from "../stores/settings-motion-store";

const COMMIT_MS = 260;
const COMMIT_SETTLE_MS = COMMIT_MS + 40;
const BACK_MS = 200;
const CANCEL_MS = 140;

interface PagerGesture {
	id: number;
	startX: number;
	startY: number;
	locked: boolean;
	direction: FolderSwipeDirection | null;
	width: number;
	/** Neighbour resolved once at lock; the drag frame never re-derives it. */
	neighborId: string | null;
	samples: SwipeSample[];
	/** Neighbour currently shown as the pill lane's active folder. */
	displayId: string | null;
	/** Latest finger delta awaiting the next vsync-aligned frame write. */
	pendingDeltaX: number;
	frame: number | null;
	/** First frame re-freezes surfaces of a neighbour mounted at lock. */
	frozeColdNeighbor: boolean;
}

export interface FolderPagerArgs {
	/** Vertical Home scroller the touch starts on. */
	scrollRef: RefObject<HTMLDivElement | null>;
	/** Track carrying current + neighbour slides; moved by transform only. */
	trackRef: RefObject<HTMLDivElement | null>;
	/** Root folder ids in tab order. */
	rootIds: readonly string[];
	activeRootId: string;
	/** Rest mode / unmounted Home disables the pager entirely. */
	enabled: boolean;
	/** Commit a settled page change (already at its final position). */
	onCommit: (folderId: string) => void;
	/**
	 * The pill lane's displayed active folder during a drag: the neighbour
	 * once the dragged page crosses the commit threshold, null otherwise
	 * (fall back to the store's active root). Lane-local reveal follows.
	 */
	onDisplayChange?: (folderId: string | null) => void;
}

export interface FolderPagerState {
	/** Direction locked by the live gesture (mount its neighbour now). */
	side: FolderSwipeDirection | null;
	/** Neighbours are mounted offscreen already, ready for the next touch. */
	preloaded: boolean;
	/**
	 * After a commit, the NEW outer neighbour on this side has not mounted
	 * yet (its mount cost is deferred off the commit task). Cleared at idle
	 * or on the next touch, whichever comes first.
	 */
	deferSide: FolderSwipeDirection | null;
}

/**
 * Continuous folder pager: horizontal touch drags move the folder pages
 * with the finger (transform on the track, no React state per move), and
 * release snaps by distance/velocity. Pointermove only records the latest
 * delta; one transform write per vsync (requestAnimationFrame) applies it,
 * with the neighbour resolved once at lock — the frame path reads no
 * layout and derives nothing. While locked, Glass surfaces inside the
 * grids are marked data-pager-frozen so they keep their tint but freeze
 * their live backdrop-filter (product.css) instead of repainting it every
 * frame; the freeze lifts at idle after the settle. Neighbour pages
 * mount at idle (and on first touch) so the gesture never pays a mount
 * hitch mid-flight; committing swaps the active folder in the same task
 * that resets the track, so the settle lands invisibly. Vertical scroll,
 * own-scroll rails, widget drags, editable fields, and an open context
 * menu all keep ownership of their gestures — see lib/folder-swipe for
 * the exclusions.
 */
export function useFolderPager({
	scrollRef,
	trackRef,
	rootIds,
	activeRootId,
	enabled,
	onCommit,
	onDisplayChange,
}: FolderPagerArgs): FolderPagerState {
	const [side, setSide] = useState<FolderSwipeDirection | null>(null);
	const [preloaded, setPreloaded] = useState(false);
	const [deferSide, setDeferSide] = useState<FolderSwipeDirection | null>(null);
	/** Glass surfaces frozen for the live drag; restored at idle on reset. */
	const frozenSurfacesRef = useRef<HTMLElement[]>([]);
	const frozenRestoreTimerRef = useRef<number | null>(null);
	const gestureRef = useRef<PagerGesture | null>(null);
	const settlingRef = useRef(false);
	const settleTimerRef = useRef<number | null>(null);
	const deferTimerRef = useRef<number | null>(null);
	const preloadedRef = useRef(false);
	const latestRef = useRef({
		rootIds,
		activeRootId,
		onCommit,
		onDisplayChange,
	});
	latestRef.current = { rootIds, activeRootId, onCommit, onDisplayChange };

	// Neighbour preload: mount both offscreen pages once Home has been
	// quiet for 2s, so the mount cost lands in idle time — never inside a
	// gesture or a section flight. Any input postpones it again; a
	// horizontal swipe warms on lock in onPointerMove instead.
	useEffect(() => {
		if (!enabled) {
			preloadedRef.current = false;
			setPreloaded(false);
			setSide(null);
			setDeferSide(null);
			return;
		}
		if (!window.matchMedia(belowBreakpointQuery("tablet")).matches) return;
		let cancelled = false;
		let delay: number | undefined;
		let idle: number | undefined;
		const clearWarm = () => {
			if (delay !== undefined) {
				window.clearTimeout(delay);
				delay = undefined;
			}
			if (idle !== undefined) {
				window.cancelIdleCallback?.(idle);
				idle = undefined;
			}
		};
		const scheduleWarm = () => {
			if (cancelled) return;
			clearWarm();
			delay = window.setTimeout(() => {
				delay = undefined;
				const warm = () => {
					idle = undefined;
					if (cancelled) return;
					preloadedRef.current = true;
					setPreloaded(true);
				};
				if (window.requestIdleCallback) {
					idle = window.requestIdleCallback(warm, { timeout: 2000 });
				} else {
					warm();
				}
			}, 2000);
		};
		const postpone = () => scheduleWarm();
		scheduleWarm();
		window.addEventListener("pointerdown", postpone, {
			capture: true,
			passive: true,
		});
		window.addEventListener("touchstart", postpone, {
			capture: true,
			passive: true,
		});
		window.addEventListener("wheel", postpone, {
			capture: true,
			passive: true,
		});
		window.addEventListener("keydown", postpone, true);
		return () => {
			cancelled = true;
			clearWarm();
			window.removeEventListener("pointerdown", postpone, true);
			window.removeEventListener("touchstart", postpone, true);
			window.removeEventListener("wheel", postpone, true);
			window.removeEventListener("keydown", postpone, true);
		};
	}, [enabled]);

	useEffect(() => {
		if (!enabled) return;
		const scrollerOrNull = scrollRef.current;
		if (!scrollerOrNull) return;
		const scroller: HTMLDivElement = scrollerOrNull;

		const track = () => trackRef.current;
		const clearSettleTimer = () => {
			if (settleTimerRef.current !== null) {
				window.clearTimeout(settleTimerRef.current);
				settleTimerRef.current = null;
			}
		};
		// Glass freeze, per surface: only real Glass surfaces inside the
		// sliding grids are marked (data-pager-frozen, product.css drops
		// their live backdrop-filter while keeping the tint). Marking the
		// surfaces themselves — never an ancestor attribute — keeps style
		// invalidation off the whole grid subtree (measured: an ancestor
		// flag cost ~100ms at lock and ~300ms at commit reset at 4x CPU).
		// In Flat/card grids there are no such surfaces and this is a
		// single empty query. Restore lands at idle after the settle, so
		// the backdrop repaint never shares the commit task.
		const restoreFrozenSurfacesNow = () => {
			const surfaces = frozenSurfacesRef.current;
			frozenSurfacesRef.current = [];
			for (const surface of surfaces) {
				delete surface.dataset.pagerFrozen;
			}
		};
		const cancelFrozenRestore = () => {
			if (frozenRestoreTimerRef.current !== null) {
				window.cancelIdleCallback?.(frozenRestoreTimerRef.current);
				window.clearTimeout(frozenRestoreTimerRef.current);
				frozenRestoreTimerRef.current = null;
			}
		};
		const scheduleRestoreFrozenSurfaces = () => {
			if (!frozenSurfacesRef.current.length) return;
			cancelFrozenRestore();
			const done = () => {
				frozenRestoreTimerRef.current = null;
				restoreFrozenSurfacesNow();
			};
			const idle = window.requestIdleCallback?.(done, { timeout: 1000 });
			frozenRestoreTimerRef.current =
				idle === undefined ? window.setTimeout(done, 400) : idle;
		};
		const freezeGlassSurfaces = () => {
			cancelFrozenRestore();
			const el = track();
			if (!el) return;
			const surfaces = el.querySelectorAll<HTMLElement>(
				"[data-glass-role], .icon-glass-tile",
			);
			if (!surfaces.length) return;
			const frozen = new Set(frozenSurfacesRef.current);
			for (const surface of surfaces) {
				surface.dataset.pagerFrozen = "true";
				frozen.add(surface);
			}
			frozenSurfacesRef.current = [...frozen];
		};
		const resetTrack = () => {
			const el = track();
			if (!el) return;
			el.style.transition = "none";
			el.style.transform = "";
			el.style.willChange = "";
			scheduleRestoreFrozenSurfaces();
		};
		const clearDisplay = (gesture: PagerGesture) => {
			if (gesture.displayId !== null) {
				gesture.displayId = null;
				latestRef.current.onDisplayChange?.(null);
			}
		};
		// Vsync-aligned drag writes: pointermove events only record the
		// latest delta (and velocity samples); this frame applies at most
		// one transform write per vsync, rounds to whole pixels so the
		// compositor moves a stable texture, and evaluates the pill-lane
		// crossing from the neighbour cached at lock. The context-menu
		// check also lives here, so it runs once per frame at most instead
		// of once per (possibly 120Hz) move event.
		const cancelDragFrame = (gesture: PagerGesture) => {
			if (gesture.frame !== null) {
				window.cancelAnimationFrame(gesture.frame);
				gesture.frame = null;
			}
		};
		const applyDragOffset = (gesture: PagerGesture, deltaX: number) => {
			const el = track();
			if (!el) return;
			const offset = Math.round(
				folderSwipeDragOffset(deltaX, gesture.neighborId !== null),
			);
			el.style.transform = `translate3d(${offset}px, 0, 0)`;
		};
		const runDragFrame = (gesture: PagerGesture) => {
			gesture.frame = null;
			if (gestureRef.current !== gesture) return;
			// A long-press menu opened under this finger: the gesture is the
			// menu's now, never a page change.
			if (document.querySelector("[data-context-menu-portal]")) {
				gestureRef.current = null;
				settleBack(gesture, CANCEL_MS);
				return;
			}
			// A cold neighbour mounts from the lock's setSide render, after
			// the lock-time freeze query ran: freeze its surfaces once on
			// the first frame (React flushes the mount before rAF).
			if (!gesture.frozeColdNeighbor) {
				gesture.frozeColdNeighbor = true;
				freezeGlassSurfaces();
			}
			const deltaX = gesture.pendingDeltaX;
			applyDragOffset(gesture, deltaX);
			// Badge follows the page mid-gesture (Vivaldi-style): once the
			// dragged page crosses the snap threshold the pill lane shows
			// the incoming folder; dragging back under it reverts. Fires
			// only on crossings, so the lane reveal stays a rare event.
			const direction = gesture.direction as FolderSwipeDirection;
			const progress = direction === "next" ? -deltaX : deltaX;
			const desired =
				gesture.neighborId !== null &&
				progress > gesture.width * FOLDER_SWIPE_COMMIT_FRACTION
					? gesture.neighborId
					: null;
			if (desired !== gesture.displayId) {
				gesture.displayId = desired;
				latestRef.current.onDisplayChange?.(desired);
			}
		};
		const scheduleDragFrame = (gesture: PagerGesture) => {
			if (gesture.frame !== null) return;
			gesture.frame = window.requestAnimationFrame(() =>
				runDragFrame(gesture),
			);
		};
		const settleBack = (gesture: PagerGesture, ms: number) => {
			cancelDragFrame(gesture);
			const el = track();
			settlingRef.current = true;
			if (el) {
				el.style.transition = `transform ${ms}ms ${EASE_OUT_CSS}`;
				el.style.transform = "translate3d(0px, 0, 0)";
			}
			clearSettleTimer();
			settleTimerRef.current = window.setTimeout(() => {
				resetTrack();
				setSide(null);
				clearDisplay(gesture);
				settlingRef.current = false;
				settleTimerRef.current = null;
			}, ms + 30);
		};
		const settleCommit = (gesture: PagerGesture, neighborId: string) => {
			cancelDragFrame(gesture);
			const el = track();
			const target =
				gesture.direction === "next" ? -gesture.width : gesture.width;
			settlingRef.current = true;
			if (el) {
				el.style.transition = `transform ${COMMIT_MS}ms ${EASE_OUT_CSS}`;
				el.style.transform = `translate3d(${target}px, 0, 0)`;
			}
			clearSettleTimer();
			settleTimerRef.current = window.setTimeout(() => {
				// One synchronous batch: the committed folder rotates into the
				// current slide (keyed slides reuse the neighbour instance now
				// sitting at 0 — no remount on the commit task) while the track
				// resets, and the new outer neighbour stays deferred so its
				// mount cost lands at idle instead of in this frame.
				const direction = gesture.direction as FolderSwipeDirection;
				flushSync(() => {
					setDeferSide(direction);
					latestRef.current.onCommit(neighborId);
				});
				resetTrack();
				// The lock side clears in a follow-up render AFTER the
				// landed frame paints: folding it into the flushSync above
				// merges two renders into one long commit task (measured
				// worse max frame), while the rotation DOM is already
				// correct — deferSide hides the new outer neighbour and
				// the side only gates the next lock's media undefer.
				setSide(null);
				clearDisplay(gesture);
				settlingRef.current = false;
				settleTimerRef.current = null;
				if (deferTimerRef.current !== null) {
					window.cancelIdleCallback?.(deferTimerRef.current);
					window.clearTimeout(deferTimerRef.current);
				}
				// Idle, not a fixed delay: the mount must never land inside
				// another gesture the user started right after swiping.
				const warm = () => {
					setDeferSide(null);
					deferTimerRef.current = null;
				};
				const idle = window.requestIdleCallback?.(warm, {
					timeout: 2500,
				});
				deferTimerRef.current =
					idle === undefined ? window.setTimeout(warm, 800) : idle;
			}, COMMIT_SETTLE_MS);
		};
		const suppressNextClick = () => {
			const swallow = (click: MouseEvent) => {
				click.preventDefault();
				click.stopPropagation();
			};
			window.addEventListener("click", swallow, {
				capture: true,
				once: true,
			});
			window.setTimeout(
				() =>
					window.removeEventListener("click", swallow, {
						capture: true,
					}),
				700,
			);
		};

		function onPointerDown(event: PointerEvent) {
			if (event.pointerType !== "touch" || !event.isPrimary) return;
			if (settlingRef.current) return;
			if (settingsMotionStore.getState().phase === "open") return;
			if (!window.matchMedia(belowBreakpointQuery("tablet")).matches) return;
			if (getActiveDrag()) return;
			if (isFolderSwipeBlockedStart(event.target, scroller)) return;
			gestureRef.current = {
				id: event.pointerId,
				startX: event.clientX,
				startY: event.clientY,
				locked: false,
				direction: null,
				// Measured only when a horizontal drag actually locks: a
				// vertical touch (section flight / scroll) must not read
				// layout or warm the neighbour grids on touchstart.
				width: 0,
				neighborId: null,
				samples: [{ x: event.clientX, t: performance.now() }],
				displayId: null,
				pendingDeltaX: 0,
				frame: null,
				frozeColdNeighbor: false,
			};
		}

		function onPointerMove(event: PointerEvent) {
			const gesture = gestureRef.current;
			if (!gesture || event.pointerId !== gesture.id) return;
			// A grid item lifted for touch-drag owns this finger now.
			if (scroller.dataset.ktabTouchDrag) {
				gestureRef.current = null;
				if (gesture.locked) settleBack(gesture, CANCEL_MS);
				return;
			}
			const deltaX = event.clientX - gesture.startX;
			const deltaY = event.clientY - gesture.startY;
			if (!gesture.locked) {
				const intent = folderSwipeIntent(deltaX, deltaY);
				if (!intent) return;
				// A long-press menu opened under this finger before the
				// lock: the gesture is the menu's now, never a page change.
				// (Once locked, the vsync frame re-checks this per frame.)
				if (document.querySelector("[data-context-menu-portal]")) {
					gestureRef.current = null;
					return;
				}
				gesture.locked = true;
				gesture.direction = intent;
				gesture.width = track()?.clientWidth ?? scroller.clientWidth;
				// Resolved once here: the drag frame and the edge-drag
				// offset read this cached neighbour instead of re-deriving
				// it (indexOf over the root lane) on every move event.
				gesture.neighborId = neighborRootId(
					latestRef.current.rootIds,
					latestRef.current.activeRootId,
					intent,
				);
				setSide(intent);
				// Horizontal intent hands the gesture the neighbours now: warm
				// them if not mounted yet, and flush any deferred outer one
				// (never on a vertical touch, which pays neither).
				if (!preloadedRef.current) {
					preloadedRef.current = true;
					setPreloaded(true);
				}
				if (deferTimerRef.current !== null) {
					window.cancelIdleCallback?.(deferTimerRef.current);
					window.clearTimeout(deferTimerRef.current);
					deferTimerRef.current = null;
				}
				setDeferSide(null);
				const el = track();
				if (el) el.style.willChange = "transform";
				// Pages slide as textures, not per-frame backdrop repaints.
				freezeGlassSurfaces();
			}
			gesture.samples.push({ x: event.clientX, t: performance.now() });
			if (gesture.samples.length > 8) gesture.samples.shift();
			// Record only: runDragFrame applies one write per vsync.
			gesture.pendingDeltaX = deltaX;
			scheduleDragFrame(gesture);
		}

		function onPointerUp(event: PointerEvent) {
			const gesture = gestureRef.current;
			if (!gesture || event.pointerId !== gesture.id) return;
			gestureRef.current = null;
			if (scroller.dataset.ktabTouchDrag) return;
			if (!gesture.locked || !gesture.direction) return;
			const { rootIds: ids, activeRootId: active } = latestRef.current;
			const neighborId = neighborRootId(ids, active, gesture.direction);
			const now = performance.now();
			const commit = shouldCommitSwipe({
				deltaX: event.clientX - gesture.startX,
				velocityX: swipeVelocityX(gesture.samples, now),
				width: gesture.width,
				direction: gesture.direction,
				hasNeighbor: neighborId !== null,
			});
			// Land the settle transition from the finger's final position,
			// not from the last vsync frame that happened to run.
			applyDragOffset(gesture, event.clientX - gesture.startX);
			if (commit && neighborId) {
				suppressNextClick();
				settleCommit(gesture, neighborId);
			} else {
				settleBack(gesture, BACK_MS);
			}
		}

		function onPointerCancel(event: PointerEvent) {
			const gesture = gestureRef.current;
			if (!gesture || event.pointerId !== gesture.id) return;
			gestureRef.current = null;
			// The browser claimed the gesture (vertical pan): glide back fast,
			// from the latest recorded finger position.
			if (gesture.locked) {
				applyDragOffset(gesture, gesture.pendingDeltaX);
				settleBack(gesture, CANCEL_MS);
			}
		}

		scroller.addEventListener("pointerdown", onPointerDown);
		scroller.addEventListener("pointermove", onPointerMove);
		scroller.addEventListener("pointerup", onPointerUp);
		scroller.addEventListener("pointercancel", onPointerCancel);
		return () => {
			scroller.removeEventListener("pointerdown", onPointerDown);
			scroller.removeEventListener("pointermove", onPointerMove);
			scroller.removeEventListener("pointerup", onPointerUp);
			scroller.removeEventListener("pointercancel", onPointerCancel);
			if (gestureRef.current) {
				cancelDragFrame(gestureRef.current);
				clearDisplay(gestureRef.current);
			}
			// A gesture already settling has no current gestureRef (its
			// timer is cancelled below, so its clearDisplay never runs):
			// clear any pill override unconditionally — the store setter
			// is equality-guarded, so this is a no-op when already null.
			latestRef.current.onDisplayChange?.(null);
			gestureRef.current = null;
			clearSettleTimer();
			if (deferTimerRef.current !== null) {
				window.cancelIdleCallback?.(deferTimerRef.current);
				window.clearTimeout(deferTimerRef.current);
				deferTimerRef.current = null;
			}
			resetTrack();
			cancelFrozenRestore();
			restoreFrozenSurfacesNow();
			settlingRef.current = false;
		};
	}, [enabled, scrollRef, trackRef]);

	return { side, preloaded, deferSide };
}
