import {
	PointerActivationConstraints,
	PointerSensor,
} from "@dnd-kit/dom";
import { DragDropProvider, DragOverlay } from "@dnd-kit/react";
import { Icon } from "@ktab/ui/icons/icon";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	hitTestGridTargetAt,
	parseGridSourceData,
	parseGridTargetData,
	type GridSourceData,
	type GridTargetData,
} from "../lib/dnd";
import {
	createGridDndSession,
	EMPTY_GRID_VISUALS,
	type GridDndHandlers,
	type GridDndSession,
	type GridPoint,
	type GridVisualState,
} from "../lib/grid-dnd-session";
import { getFrozenDragGroup } from "../lib/history-capture";
import { useAutoscroll } from "../lib/autoscroll";
import type { AutoscrollSession } from "../lib/autoscroll";
import { faviconUrl } from "../lib/url";
import { useSelectionStore } from "../stores/selection-store";
import { useSetupStore } from "../stores/setup-store";
import type { ItemRef } from "../lib/item-order";
import { useSpringLoad } from "./use-spring-load";

export type { GridDndHandlers } from "../lib/grid-dnd-session";

/**
 * Host-owned tab-bar drag surface: FolderTabs registers its intent
 * resolution (gap preview, nest/blocked, drop commits) here; the
 * coordinator routes tab-bar operations to it.
 */
export interface GridDndTabSurface {
	onTabDragStart: (folderId: string) => void;
	onTabBarOver: (point: GridPoint, dragged: ItemRef) => void;
	onTabBarEnd: (point: GridPoint, dragged: ItemRef, canceled: boolean) => void;
	onTabOverflowDrop: (folderId: string, dragged: ItemRef) => void;
	onSourceEnd?: () => void;
}

/** Host-owned tray drag surface (group freeze + gesture capture). */
export interface GridDndTraySurface {
	onTrayDragStart: () => ItemRef | undefined;
	onSourceEnd?: () => void;
}

interface GridDndContextValue {
	visuals: GridVisualState;
	session: GridDndSession;
	registerContainer: (containerId: string, handlers: GridDndHandlers) => void;
	unregisterContainer: (
		containerId: string,
		handlers: GridDndHandlers,
	) => void;
	registerSurface: (
		kind: "tabs" | "tray",
		surface: GridDndTabSurface | GridDndTraySurface | null,
	) => void;
}

const GridDndContext = createContext<GridDndContextValue | null>(null);

interface ActiveOverlay {
	source: GridSourceData;
	ref: ItemRef;
}

/**
 * The single dnd-kit provider for every grid drag surface (grid cells,
 * folder previews/stacks, tab bar, selection tray, history spring).
 * Mounted once at the app root so cross-surface drags (tab → grid,
 * tray → grid) share one operation — the HTML5 engine's module payload
 * used to bridge those surfaces by hand.
 *
 * Sensors: PointerSensor with a 5px distance for mouse/pen (the old
 * HTML5 drags activated on movement, clicks stayed clicks). Touch never
 * activates here: touch arbitration is bespoke product logic that stays
 * custom — grid lift → live-reorder → selection tiers
 * (use-touch-item-drag) and pill hold-to-reorder (folder-tabs) already
 * own those gestures over the same store operations, and a second touch
 * claimant would double-drive them. KeyboardSensor stays default but
 * does not engage from tile focus (focus lands on the tile's inner
 * link/button, and Space there toggles selection) — keyboard drag stays
 * unreachable, at parity with the HTML5 engine. Escape cancels either
 * way: the coordinator's own listener restores the order snapshot.
 */
export function GridDragDropProvider({ children }: { children: ReactNode }) {
	const [visuals, setVisuals] = useState<GridVisualState>(EMPTY_GRID_VISUALS);
	const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay | null>(
		null,
	);
	const containersRef = useRef(new Map<string, GridDndHandlers>());
	const tabSurfaceRef = useRef<GridDndTabSurface | null>(null);
	const traySurfaceRef = useRef<GridDndTraySurface | null>(null);
	const springRef = useRef<ReturnType<typeof useSpringLoad> | null>(null);
	const autoscrollRef = useRef<AutoscrollSession | null>(null);
	const lastPointerRef = useRef<GridPoint | null>(null);
	const fallbackPointerUpRef = useRef<
		((event: PointerEvent) => void) | null
	>(null);
	const sessionRef = useRef<GridDndSession | null>(null);

	if (sessionRef.current === null) {
		sessionRef.current = createGridDndSession({
			getContainerHandlers: (containerId) =>
				containersRef.current.get(containerId),
			onVisuals: (next) => setVisuals(next),
			feedAutoscroll: (point) => autoscrollRef.current?.feed(point),
			stopAutoscroll: () => autoscrollRef.current?.stop(),
			resetAutoscrollContainer: () =>
				autoscrollRef.current?.setContainer(undefined),
			springStart: () => springRef.current?.start(),
			springRestart: () => springRef.current?.restart(),
			springCancel: () => springRef.current?.cancel(),
			startTabDrag: (folderId) =>
				tabSurfaceRef.current?.onTabDragStart(folderId),
			startTrayDrag: () => traySurfaceRef.current?.onTrayDragStart(),
			onTabBarOver: (point, dragged) =>
				tabSurfaceRef.current?.onTabBarOver(point, dragged),
			onTabBarEnd: (point, dragged, canceled) =>
				tabSurfaceRef.current?.onTabBarEnd(point, dragged, canceled),
			onTabOverflowDrop: (folderId, dragged) =>
				tabSurfaceRef.current?.onTabOverflowDrop(folderId, dragged),
			onSourceEnd: (source) => {
				if (source.type === "tab") tabSurfaceRef.current?.onSourceEnd?.();
				else if (source.type === "tray")
					traySurfaceRef.current?.onSourceEnd?.();
			},
		});
	}
	const session = sessionRef.current;

	const spring = useSpringLoad(() => sessionRef.current?.fireSpringLoad());
	springRef.current = spring;

	const autoscroll = useAutoscroll({
		windowFallback: true,
		// H11: the scroll loop moves content under a stationary pointer, so
		// every applied delta re-hit-tests and re-resolves the intent.
		onScroll: () => {
			const point = lastPointerRef.current;
			const live = sessionRef.current;
			if (!point || !live?.hasLiveDrag()) return;
			const hit = hitTestGridTargetAt(point.x, point.y);
			live.dragOver(
				hit?.data ?? null,
				point,
				hit ? hit.element.getBoundingClientRect() : null,
			);
		},
	});
	autoscrollRef.current = autoscroll;

	const registerContainer = useCallback(
		(containerId: string, handlers: GridDndHandlers) => {
			containersRef.current.set(containerId, handlers);
		},
		[],
	);
	const unregisterContainer = useCallback(
		(containerId: string, handlers: GridDndHandlers) => {
			if (containersRef.current.get(containerId) === handlers) {
				containersRef.current.delete(containerId);
			}
		},
		[],
	);
	const registerSurface = useCallback(
		(
			kind: "tabs" | "tray",
			surface: GridDndTabSurface | GridDndTraySurface | null,
		) => {
			if (kind === "tabs") {
				tabSurfaceRef.current = surface as GridDndTabSurface | null;
			} else {
				traySurfaceRef.current = surface as GridDndTraySurface | null;
			}
		},
		[],
	);

	const contextValue = useMemo<GridDndContextValue>(
		() => ({
			visuals,
			session,
			registerContainer,
			unregisterContainer,
			registerSurface,
		}),
		[visuals, session, registerContainer, unregisterContainer, registerSurface],
	);

	const removeFallback = useCallback(() => {
		if (fallbackPointerUpRef.current) {
			window.removeEventListener("pointerup", fallbackPointerUpRef.current);
			fallbackPointerUpRef.current = null;
		}
	}, []);

	/**
	 * A pointer drag that ends without being cancelled still delivers a
	 * click to the element under the pointer on pointerup (the HTML5
	 * engine never produced one). Swallow the first click after any
	 * settled drag — same one-shot pattern as the touch engine.
	 */
	const installClickSwallow = useCallback(() => {
		const swallow = (click: MouseEvent) => {
			click.preventDefault();
			click.stopPropagation();
		};
		window.addEventListener("click", swallow, { capture: true, once: true });
		window.setTimeout(
			() => window.removeEventListener("click", swallow, { capture: true }),
			700,
		);
	}, []);

	/**
	 * Spring-load recovery: navigating into a folder unmounts the source
	 * cell, which can kill the dnd-kit operation before pointerup. The
	 * session stays live in that case ("stays-live"); this one-shot
	 * pointerup resolves the drop by hit-test wherever the pointer lands.
	 */
	const installPointerUpFallback = useCallback(() => {
		removeFallback();
		const onPointerUp = (event: PointerEvent) => {
			fallbackPointerUpRef.current = null;
			const live = sessionRef.current;
			if (!live?.hasLiveDrag()) return;
			const point = { x: event.clientX, y: event.clientY };
			const hit = hitTestGridTargetAt(point.x, point.y);
			live.dragEnd(
				hit?.data ?? null,
				point,
				hit ? hit.element.getBoundingClientRect() : null,
				false,
			);
			setActiveOverlay(null);
			installClickSwallow();
		};
		fallbackPointerUpRef.current = onPointerUp;
		window.addEventListener("pointerup", onPointerUp);
	}, [installClickSwallow, removeFallback]);

	// Escape cancels the gesture (restores the order snapshot) even when
	// the pointer sensor does not cancel the operation itself.
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			if (!sessionRef.current?.hasLiveDrag()) return;
			sessionRef.current.cancel();
			removeFallback();
			setActiveOverlay(null);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			removeFallback();
		};
	}, [removeFallback]);

	function resolveOver(operation: {
		position: { current: GridPoint };
		target: { data: unknown; element?: Element | null } | null;
	}): { data: GridTargetData; rect: DOMRect | null } | null {
		const point = operation.position.current;
		const hit = hitTestGridTargetAt(point.x, point.y);
		if (hit) return { data: hit.data, rect: hit.element.getBoundingClientRect() };
		const targetData = operation.target
			? parseGridTargetData(
					operation.target.data as Record<string, unknown> | undefined,
				)
			: null;
		if (!targetData) return null;
		return {
			data: targetData,
			rect: operation.target?.element?.getBoundingClientRect() ?? null,
		};
	}

	return (
		<GridDndContext.Provider value={contextValue}>
			<DragDropProvider
				sensors={(defaults) => [
					...defaults.filter((sensor) => sensor !== PointerSensor),
					PointerSensor.configure({
						// Mouse/pen activate after 5px of travel (clicks stay
						// clicks); touch is refused outright below.
						activationConstraints: () => [
							new PointerActivationConstraints.Distance({ value: 5 }),
						],
						preventActivation: (event, source) => {
							// Touch belongs to the bespoke touch engines (see the
							// provider docstring): never activate dnd-kit on touch.
							if (event.pointerType === "touch") return true;
							const target = event.target;
							if (!(target instanceof Element)) return false;
							if (target.closest("[data-selection-checkbox]")) return true;
							const sourceData = parseGridSourceData(
								source.data as Record<string, unknown> | undefined,
							);
							// The tray surface is one big draggable, but its buttons
							// stay buttons — only the preview cluster handle drags.
							if (sourceData?.type === "tray") {
								const control = target.closest(
									"button, [role='menuitem']",
								);
								if (control && !control.closest("[data-tray-drag-handle]")) {
									return true;
								}
							}
							return false;
						},
					}),
				]}
				onDragStart={(event) => {
					const data = parseGridSourceData(
						event.operation.source?.data as
							| Record<string, unknown>
							| undefined,
					);
					if (!data) return;
					const effective = session.dragStart(data);
					lastPointerRef.current = event.operation.position.current;
					setActiveOverlay({ source: data, ref: effective });
					installPointerUpFallback();
				}}
				onDragMove={(event) => {
					if (!session.hasLiveDrag()) return;
					const point = event.operation.position.current;
					lastPointerRef.current = point;
					const resolved = resolveOver(event.operation);
					session.dragOver(resolved?.data ?? null, point, resolved?.rect ?? null);
				}}
				onDragOver={(event) => {
					if (!session.hasLiveDrag()) return;
					const point = event.operation.position.current;
					lastPointerRef.current = point;
					const resolved = resolveOver(event.operation);
					session.dragOver(resolved?.data ?? null, point, resolved?.rect ?? null);
				}}
				onDragEnd={(event) => {
					const point = event.operation.position.current;
					const resolved = resolveOver(event.operation);
					const result = session.dragEnd(
						resolved?.data ?? null,
						point,
						resolved?.rect ?? null,
						event.canceled,
					);
					if (result === "ended") {
						removeFallback();
						setActiveOverlay(null);
						installClickSwallow();
					}
					// "stays-live": the pointerup fallback settles the drop.
				}}
			>
				{children}
				<DragOverlay
					style={{ pointerEvents: "none" }}
					dropAnimation={null}
					disabled={(source) =>
						!parseGridSourceData(
							source?.data as Record<string, unknown> | undefined,
						)
					}
				>
					{() =>
						activeOverlay ? <GridDragGhost active={activeOverlay} /> : null
					}
				</DragOverlay>
			</DragDropProvider>
		</GridDndContext.Provider>
	);
}

/**
 * The drag ghost, reproducing the old native drag image metrics: a 48px
 * tile with the item's icon for a single drag, and the stacked-tiles +
 * count badge for multi-item transport (the tray and grid-selection
 * drags). Tab pills keep a pill-shaped chip with the folder name.
 */
function GridDragGhost({ active }: { active: ActiveOverlay }) {
	const cards = useSetupStore((s) => s.cards);
	const folders = useSetupStore((s) => s.folders);
	const selectedIds = useSelectionStore((s) => s.selectedIds);
	const { source, ref } = active;

	if (source.type === "tab") {
		const folder = folders.find((candidate) => candidate.id === ref.id);
		return (
			<div className="flex h-8 items-center rounded-full bg-foreground/10 px-3 text-[13px] ring-1 ring-foreground/30 backdrop-blur">
				{folder?.name ?? "Folder"}
			</div>
		);
	}

	const frozenCount = getFrozenDragGroup()?.length ?? 0;
	const count =
		frozenCount > 0
			? frozenCount
			: selectedIds.includes(ref.id) && selectedIds.length > 1
				? selectedIds.length
				: 1;

	if (count > 1) {
		return (
			<div
				aria-hidden="true"
				style={{ position: "relative", width: 52, height: 44 }}
			>
				<div
					style={{
						position: "absolute",
						left: 8,
						top: 0,
						width: 32,
						height: 32,
						borderRadius: 9,
						background: "rgba(60,60,64,0.92)",
						border: "1px solid rgba(255,255,255,0.22)",
						transform: "rotate(-7deg)",
					}}
				/>
				<div
					style={{
						position: "absolute",
						left: 2,
						top: 5,
						width: 32,
						height: 32,
						borderRadius: 9,
						background: "rgba(38,38,42,0.96)",
						border: "1px solid rgba(255,255,255,0.28)",
						boxShadow: "0 8px 20px rgba(0,0,0,0.4)",
						transform: "rotate(4deg)",
					}}
				/>
				<div
					style={{
						position: "absolute",
						right: -2,
						bottom: -2,
						minWidth: 20,
						height: 20,
						padding: "0 5px",
						borderRadius: 999,
						background: "#0a84ff",
						color: "#fff",
						font: "600 11px/20px -apple-system,BlinkMacSystemFont,sans-serif",
						textAlign: "center",
					}}
				>
					{count > 99 ? "99+" : String(count)}
				</div>
			</div>
		);
	}

	const card =
		ref.kind === "card" ? cards.find((c) => c.id === ref.id) : undefined;
	return (
		<div
			aria-hidden="true"
			style={{
				display: "flex",
				position: "relative",
				width: 48,
				height: 48,
				alignItems: "center",
				justifyContent: "center",
				overflow: "hidden",
				borderRadius: 14,
				background: "linear-gradient(145deg,#f8f9fc 0%,#dfe4ec 100%)",
				boxShadow: "0 10px 22px rgba(0,0,0,0.28)",
			}}
		>
			{card ? (
				<img
					src={card.favicon || faviconUrl(card.url)}
					alt=""
					draggable={false}
					style={{ width: "62%", height: "62%", objectFit: "contain" }}
				/>
			) : (
				<Icon name="folder" size={24} aria-hidden="true" />
			)}
		</div>
	);
}

function delegatingHandlers(
	get: () => GridDndHandlers,
): GridDndHandlers {
	return {
		onLiveReorder: (...args) => get().onLiveReorder(...args),
		onCombineCards: (...args) => get().onCombineCards(...args),
		onDropOnFolder: (...args) => get().onDropOnFolder(...args),
		onBackgroundDrop: (...args) => get().onBackgroundDrop(...args),
		onForeignEdgeDrop: (...args) => get().onForeignEdgeDrop?.(...args),
		onOpenFolder: (...args) => get().onOpenFolder(...args),
		onPreviewLiveReorder: (...args) => get().onPreviewLiveReorder?.(...args),
		onPreviewDrop: (...args) => get().onPreviewDrop?.(...args),
		onResolveDragGroup: (...args) => get().onResolveDragGroup?.(...args) ?? [],
		canNest: (...args) => get().canNest(...args),
		isInContainer: (...args) => get().isInContainer(...args),
		onSnapshotOrder: () => get().onSnapshotOrder?.() ?? null,
		onRestoreOrder: (...args) => get().onRestoreOrder?.(...args),
		onItemDragStart: (...args) => get().onItemDragStart?.(...args),
		onDropSettled: (...args) => get().onDropSettled?.(...args),
	};
}

export interface GridDndState {
	drag: ItemRef | null;
	insertion: GridVisualState["insertion"];
	combineKey: string | null;
	nestId: string | null;
	previewInsertion: GridVisualState["previewInsertion"];
	refuseGroup: string | null;
	/** Settle a stale gesture (e.g. the container swapped mid-drag). */
	reset: () => void;
	/** Clear hover visuals while preserving the live drag payload. */
	resetVisuals: () => void;
}

/**
 * Register one grid container's handlers with the coordinator and read
 * back its slice of the visual state. Outside the provider (unit-test
 * harnesses) this is inert: no drag source can exist without the
 * provider, so every field stays empty.
 */
export function useGridDnd(
	handlers: GridDndHandlers,
	containerId: string,
): GridDndState {
	const ctx = useContext(GridDndContext);
	const handlersRef = useRef(handlers);
	handlersRef.current = handlers;
	const delegating = useMemo(
		() => delegatingHandlers(() => handlersRef.current),
		[],
	);
	const registerContainer = ctx?.registerContainer;
	const unregisterContainer = ctx?.unregisterContainer;
	useEffect(() => {
		if (!registerContainer || !unregisterContainer) return;
		registerContainer(containerId, delegating);
		return () => unregisterContainer(containerId, delegating);
	}, [
		registerContainer,
		unregisterContainer,
		containerId,
		delegating,
	]);

	const session = ctx?.session;
	const reset = useCallback(() => session?.reset(), [session]);
	const resetVisuals = useCallback(
		() => session?.resetVisuals(containerId),
		[session, containerId],
	);

	const visuals = ctx?.visuals;
	const mine = visuals && visuals.containerId === containerId ? visuals : null;
	return {
		drag: mine?.drag ?? null,
		insertion: mine?.insertion ?? null,
		combineKey: mine?.combineKey ?? null,
		nestId: mine?.nestId ?? null,
		previewInsertion: mine?.previewInsertion ?? null,
		refuseGroup: mine?.refuseGroup ?? null,
		reset,
		resetVisuals,
	};
}

/**
 * Register a host-owned drag surface (tab bar / tray) with the
 * coordinator. Handlers are read through a ref, so callers may pass a
 * fresh object every render.
 */
export function useRegisterGridDndSurface(
	kind: "tabs",
	surface: GridDndTabSurface | null,
): void;
export function useRegisterGridDndSurface(
	kind: "tray",
	surface: GridDndTraySurface | null,
): void;
export function useRegisterGridDndSurface(
	kind: "tabs" | "tray",
	surface: GridDndTabSurface | GridDndTraySurface | null,
): void {
	const ctx = useContext(GridDndContext);
	const surfaceRef = useRef(surface);
	surfaceRef.current = surface;
	const registerSurface = ctx?.registerSurface;
	useEffect(() => {
		if (!registerSurface) return;
		// Register a stable delegating surface once; reads go through the ref.
		const delegating =
			kind === "tabs"
				? {
						onTabDragStart: (folderId: string) =>
							(
								surfaceRef.current as GridDndTabSurface | null
							)?.onTabDragStart(folderId),
						onTabBarOver: (point: GridPoint, dragged: ItemRef) =>
							(
								surfaceRef.current as GridDndTabSurface | null
							)?.onTabBarOver(point, dragged),
						onTabBarEnd: (
							point: GridPoint,
							dragged: ItemRef,
							canceled: boolean,
						) =>
							(
								surfaceRef.current as GridDndTabSurface | null
							)?.onTabBarEnd(point, dragged, canceled),
						onTabOverflowDrop: (folderId: string, dragged: ItemRef) =>
							(
								surfaceRef.current as GridDndTabSurface | null
							)?.onTabOverflowDrop(folderId, dragged),
						onSourceEnd: () =>
							(surfaceRef.current as GridDndTabSurface | null)?.onSourceEnd?.(),
					}
				: {
						onTrayDragStart: () =>
							(
								surfaceRef.current as GridDndTraySurface | null
							)?.onTrayDragStart(),
						onSourceEnd: () =>
							(surfaceRef.current as GridDndTraySurface | null)?.onSourceEnd?.(),
					};
		registerSurface(kind, delegating);
		return () => registerSurface(kind, null);
	}, [registerSurface, kind]);
}
