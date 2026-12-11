import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuRadioGroup,
	ContextMenuRadioItem,
	ContextMenuSeparator,
	ContextMenuSub,
	ContextMenuSubContent,
	ContextMenuSubTrigger,
	ContextMenuTrigger,
} from "@ktab/ui/components/motion/context-menu";
import {
	MorphPopover,
	MorphPopoverContent,
} from "@ktab/ui/components/motion/popover-morph";
import { Icon } from "@ktab/ui/icons/icon";
import { ITEM_DRAG_INTENT_PX } from "@ktab/ui/lib/touch";
import {
	glassDropdownItem,
	glassMenu,
	wallpaperText,
} from "@ktab/ui/product/glass";
import { motion, useReducedMotion } from "motion/react";
import {
	type KeyboardEvent,
	memo,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { cn } from "../../lib/utils";
import { requestWidgetAction } from "../../lib/widget-actions";
import { moveWidget } from "../../lib/widget-order";
import { disableAllWidgets } from "../../lib/widget-settings";
import { useSetupStore } from "../../stores/setup-store";
import { useWidgetDragStore } from "../../stores/widget-drag-store";
import type {
	DashboardWidgetId,
	GitHubHeatmapPalette,
	MusicAppearance,
	WidgetAppearance,
	WidgetPlacement,
	WidgetSizePreference,
} from "../../types";
import { useAppearance } from "./appearance-provider";
import type { SettingsPaneId } from "./settings/settings-types";

interface WidgetSectionItem {
	id: DashboardWidgetId;
	content: ReactNode;
}

interface WidgetSectionProps {
	items: WidgetSectionItem[];
	/** Which zone this instance renders: the clock row or the lower shelf. */
	placement: WidgetPlacement;
	/** Moves a widget between the clock row and the shelf. */
	onPlacementChange?: (
		id: DashboardWidgetId,
		placement: WidgetPlacement,
	) => void;
	/** Opens Settings; the optional pane targets the widget CTA's destination. */
	onOpenSettings?: (pane?: SettingsPaneId) => void;
}

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
	weather: "Weather",
	music: "Music",
	market: "Market",
	github: "GitHub",
};

const COMMON_APPEARANCES = [
	{ value: "glass", label: "Liquid Glass" },
	{ value: "flat", label: "Flat" },
	{ value: "oled", label: "OLED" },
] as const;

const APPEARANCE_OPTIONS: Record<
	DashboardWidgetId,
	readonly { value: string; label: string }[]
> = {
	weather: [
		...COMMON_APPEARANCES,
		{ value: "atmospheric", label: "Atmospheric" },
	],
	music: [...COMMON_APPEARANCES, { value: "album-blur", label: "Album Blur" }],
	market: COMMON_APPEARANCES,
	github: COMMON_APPEARANCES,
};

const GITHUB_PALETTES: readonly {
	value: GitHubHeatmapPalette;
	label: string;
	color: string;
}[] = [
	{ value: "github", label: "GitHub green", color: "#238636" },
	{ value: "blue", label: "Blue", color: "#388bfd" },
	{ value: "purple", label: "Purple", color: "#a371f7" },
	{ value: "orange", label: "Orange", color: "#da8123" },
	{ value: "monochrome", label: "Monochrome", color: "#969696" },
];

const WIDGET_EASE = [0.22, 1, 0.36, 1] as const;
const INTERACTIVE_SELECTOR =
	"button, a, input, textarea, select, summary, [contenteditable='true'], [role='button'], [role='link'], [data-widget-no-drag]";
const WIDGET_SLOT_SELECTOR = "[data-widget-slot-id]";
// Drag intent is the shared touch arbitration threshold (12px, beyond the
// long-press tolerance): movement cancels the menu timer before a drag may
// start, so a widget press can never open the menu mid-drag.
const WIDGET_DRAG_THRESHOLD = ITEM_DRAG_INTENT_PX;

interface WidgetPointerDrag {
	id: DashboardWidgetId;
	pointerId: number;
	originX: number;
	originY: number;
	started: boolean;
	/** The slot being dragged; its inner layer follows the pointer. */
	element: HTMLElement;
	/** Placement of the slot under the pointer, when it is not this section's. */
	targetPlacement: WidgetPlacement | null;
}

/** A responsive widget shelf with whole-surface drag and saved keyboard order. */
function WidgetSectionImpl({
	items,
	placement,
	onPlacementChange,
	onOpenSettings,
}: WidgetSectionProps) {
	const widgetSettings = useSetupStore((state) => state.settings.widgets);
	const weatherSettings = useSetupStore((state) => state.settings.weather);
	const updateSettings = useSetupStore((state) => state.updateSettings);
	const dragActive = useWidgetDragStore((state) => state.active);
	const setDragActive = useWidgetDragStore((state) => state.setActive);
	const { isLiquid, resolvedDark } = useAppearance();
	const reducedMotion = useReducedMotion() ?? false;
	const order = widgetSettings.order;
	const [previewOrder, setPreviewOrder] = useState(order);
	const previewOrderRef = useRef(order);
	const [draggingId, setDraggingId] = useState<DashboardWidgetId | null>(null);
	const [dropTargetId, setDropTargetId] = useState<DashboardWidgetId | null>(
		null,
	);
	const [announcement, setAnnouncement] = useState("");
	const [manageOpen, setManageOpen] = useState(false);
	const pointerDragRef = useRef<WidgetPointerDrag | null>(null);
	const menuItemClass = cn(
		"gap-2.5",
		glassDropdownItem(isLiquid, resolvedDark, { pillOwned: true }),
	);

	const placementOf = (id: DashboardWidgetId): WidgetPlacement =>
		widgetSettings.placement[id] ?? "shelf";
	const weatherVisible =
		weatherSettings.enabled &&
		(weatherSettings.display === "compact" ||
			weatherSettings.display === "expanded" ||
			weatherSettings.display === "widget");
	const visibleItems = items.filter((item) => {
		if (item.id === "weather") return weatherVisible;
		return widgetSettings[item.id].enabled;
	});
	const visibleIds = new Set(visibleItems.map((item) => item.id));
	const orderedItems = previewOrder
		.map((id) => visibleItems.find((item) => item.id === id))
		.filter(
			(item): item is WidgetSectionItem =>
				item !== undefined && placementOf(item.id) === placement,
		);

	useEffect(() => {
		if (draggingId !== null) return;
		previewOrderRef.current = order;
		setPreviewOrder(order);
	}, [draggingId, order]);

	// Hidden widgets simply leave the screen. While a drag is live, an empty
	// zone keeps one drop strip so widgets can always move between the clock
	// row and the shelf.
	if (orderedItems.length === 0) {
		if (!dragActive) return null;
		return (
			<section
				aria-label="Widgets"
				className="speed-dial-widget-section"
				data-widget-placement={placement}
			>
				<div
					className="speed-dial-widget-drop-strip"
					data-widget-clock-drop="true"
				>
					<p>
						{placement === "clock"
							? "Drop a widget beside the clock"
							: "Drop a widget on the shelf"}
					</p>
				</div>
			</section>
		);
	}

	function saveOrder(nextOrder: DashboardWidgetId[]) {
		previewOrderRef.current = nextOrder;
		setPreviewOrder(nextOrder);
		updateSettings({ widgets: { ...widgetSettings, order: nextOrder } });
	}

	function startPointerDrag(
		id: DashboardWidgetId,
		event: PointerEvent<HTMLDivElement>,
	) {
		if (event.button !== 0 || !event.isPrimary) return;
		const target = event.target;
		if (target instanceof Element && target.closest(INTERACTIVE_SELECTOR)) {
			return;
		}
		pointerDragRef.current = {
			id,
			pointerId: event.pointerId,
			originX: event.clientX,
			originY: event.clientY,
			started: false,
			element: event.currentTarget,
			targetPlacement: null,
		};
		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			// Pointer capture is not available in a few embedded test surfaces.
		}
	}

	function updateDropPosition(event: PointerEvent<HTMLDivElement>) {
		const drag = pointerDragRef.current;
		if (!drag) return false;
		const hitTarget = document.elementFromPoint?.(event.clientX, event.clientY);
		if (!(hitTarget instanceof Element)) {
			drag.targetPlacement = null;
			setDropTargetId(null);
			return false;
		}
		// The empty clock-row strip accepts a placement change with no reorder.
		const dropStrip = hitTarget.closest<HTMLElement>(
			"[data-widget-clock-drop]",
		);
		if (dropStrip) {
			drag.targetPlacement =
				dropStrip.closest<HTMLElement>("[data-widget-placement]")?.dataset
					.widgetPlacement === "clock"
					? "clock"
					: "shelf";
			setDropTargetId(null);
			return drag.targetPlacement !== placement;
		}
		drag.targetPlacement = null;
		const targetSlot = hitTarget.closest<HTMLElement>(WIDGET_SLOT_SELECTOR);
		const targetId = targetSlot?.dataset.widgetSlotId as
			| DashboardWidgetId
			| undefined;
		if (!targetSlot || !targetId || targetId === drag.id) {
			setDropTargetId(null);
			return false;
		}
		const bounds = targetSlot.getBoundingClientRect();
		const sameRow =
			event.clientY >= bounds.top && event.clientY <= bounds.bottom;
		const after = sameRow
			? event.clientX >= bounds.left + bounds.width / 2
			: event.clientY >= bounds.top + bounds.height / 2;
		const next = moveWidget(previewOrderRef.current, drag.id, targetId, after);
		previewOrderRef.current = next;
		setDropTargetId(targetId);
		// A slot in the other zone moves the widget between placements; the
		// drop applies the reorder above together with the placement change.
		drag.targetPlacement =
			(targetSlot.closest<HTMLElement>("[data-widget-placement]")?.dataset
				.widgetPlacement as WidgetPlacement | undefined) ?? placement;
		return true;
	}

	function movePointerDrag(event: PointerEvent<HTMLDivElement>) {
		const drag = pointerDragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		if (!drag.started) {
			const distance = Math.hypot(
				event.clientX - drag.originX,
				event.clientY - drag.originY,
			);
			if (distance < WIDGET_DRAG_THRESHOLD) return;
			drag.started = true;
			previewOrderRef.current = order;
			setPreviewOrder(order);
			setDraggingId(drag.id);
		}
		event.preventDefault();
		updateDropPosition(event);
	}

	function settleDragLayer(drag: WidgetPointerDrag) {
		const layer = drag.element.querySelector<HTMLElement>(
			"[data-widget-drag-layer]",
		);
		if (!layer) return;
		layer.style.transition = `transform 200ms cubic-bezier(${WIDGET_EASE.join(
			", ",
		)})`;
		layer.style.transform = "";
		window.setTimeout(() => {
			layer.style.transition = "";
		}, 220);
	}

	function finishPointerDrag(event: PointerEvent<HTMLDivElement>) {
		const drag = pointerDragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		if (drag.started) {
			const overWidget = updateDropPosition(event);
			if (overWidget) {
				saveOrder(previewOrderRef.current);
				if (drag.targetPlacement && drag.targetPlacement !== placement) {
					onPlacementChange?.(drag.id, drag.targetPlacement);
					setAnnouncement(
						`${WIDGET_LABELS[drag.id]} moved ${
							drag.targetPlacement === "clock"
								? "beside the clock"
								: "to the widget shelf"
						}.`,
					);
				} else {
					setAnnouncement(
						`${WIDGET_LABELS[drag.id]} moved to position ${
							previewOrderRef.current
								.filter((id) => visibleIds.has(id))
								.indexOf(drag.id) + 1
						} of ${visibleItems.length}.`,
					);
				}
			} else {
				previewOrderRef.current = order;
				setPreviewOrder(order);
			}
		} else {
			previewOrderRef.current = order;
			setPreviewOrder(order);
		}
		settleDragLayer(drag);
		pointerDragRef.current = null;
		setDraggingId(null);
		setDropTargetId(null);
		setDragActive(false);
	}

	function cancelPointerDrag(event: PointerEvent<HTMLDivElement>) {
		const drag = pointerDragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		if (drag.started) settleDragLayer(drag);
		pointerDragRef.current = null;
		previewOrderRef.current = order;
		setPreviewOrder(order);
		setDraggingId(null);
		setDropTargetId(null);
	}

	function handleReorderKey(
		id: DashboardWidgetId,
		event: KeyboardEvent<HTMLDivElement>,
	) {
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		const currentVisible = previewOrder.filter((candidate) =>
			visibleIds.has(candidate),
		);
		const currentIndex = currentVisible.indexOf(id);
		const direction = event.key === "ArrowRight" ? 1 : -1;
		const target = currentVisible[currentIndex + direction];
		if (!target) return;
		event.preventDefault();
		const next = moveWidget(previewOrderRef.current, id, target, direction > 0);
		saveOrder(next);
		setAnnouncement(
			`${WIDGET_LABELS[id]} moved to position ${currentIndex + direction + 1} of ${visibleItems.length}.`,
		);
	}

	function currentAppearance(id: DashboardWidgetId): string {
		return id === "weather"
			? weatherSettings.appearance
			: widgetSettings[id].appearance;
	}

	function updateAppearance(id: DashboardWidgetId, appearance: string) {
		if (id === "weather") {
			updateSettings({
				weather: {
					...weatherSettings,
					appearance: appearance as typeof weatherSettings.appearance,
				},
			});
		} else if (id === "music") {
			updateSettings({
				widgets: {
					...widgetSettings,
					music: {
						...widgetSettings.music,
						appearance: appearance as MusicAppearance,
					},
				},
			});
		} else if (id === "market") {
			updateSettings({
				widgets: {
					...widgetSettings,
					market: {
						...widgetSettings.market,
						appearance: appearance as WidgetAppearance,
					},
				},
			});
		} else {
			updateSettings({
				widgets: {
					...widgetSettings,
					github: {
						...widgetSettings.github,
						appearance: appearance as WidgetAppearance,
					},
				},
			});
		}
	}

	function currentSize(id: DashboardWidgetId): WidgetSizePreference {
		if (id === "weather") {
			return weatherSettings.display === "compact" ? "compact" : "expanded";
		}
		return widgetSettings[id].size;
	}

	function updateSize(id: DashboardWidgetId, size: WidgetSizePreference) {
		if (id === "weather") {
			updateSettings({ weather: { ...weatherSettings, display: size } });
		} else if (id === "music") {
			updateSettings({
				widgets: {
					...widgetSettings,
					music: { ...widgetSettings.music, size },
				},
			});
		} else if (id === "market") {
			updateSettings({
				widgets: {
					...widgetSettings,
					market: { ...widgetSettings.market, size },
				},
			});
		} else {
			updateSettings({
				widgets: {
					...widgetSettings,
					github: { ...widgetSettings.github, size },
				},
			});
		}
	}

	/** One settings write turns every widget off together, from the shelf menu. */
	function hideAllWidgets() {
		updateSettings(
			disableAllWidgets({ weather: weatherSettings, widgets: widgetSettings }),
		);
	}

	function hideWidget(id: DashboardWidgetId) {
		if (id === "weather") {
			updateSettings({ weather: { ...weatherSettings, enabled: false } });
		} else if (id === "music") {
			updateSettings({
				widgets: {
					...widgetSettings,
					music: { ...widgetSettings.music, enabled: false },
				},
			});
		} else if (id === "market") {
			updateSettings({
				widgets: {
					...widgetSettings,
					market: { ...widgetSettings.market, enabled: false },
				},
			});
		} else {
			updateSettings({
				widgets: {
					...widgetSettings,
					github: { ...widgetSettings.github, enabled: false },
				},
			});
		}
	}

	function updateGitHubPalette(palette: GitHubHeatmapPalette) {
		updateSettings({
			widgets: {
				...widgetSettings,
				github: { ...widgetSettings.github, palette },
			},
		});
	}

	function runSpecificAction(id: DashboardWidgetId) {
		if (id === "weather" || id === "market" || id === "github") {
			requestWidgetAction(id, "refresh");
		} else {
			requestWidgetAction("music", "open-audio-output");
		}
	}

	/**
	 * The zone's options control: a bare ellipsis glyph that floats fully above
	 * the last widget's top-right corner, outside the card, so it tracks the
	 * last widget through reorder, wrapping and size changes instead of
	 * anchoring to the section edge. Always visible as just the glyph; the
	 * circular chip is the hover/focus shape only (true-circle exception).
	 * The menu is the beui morph popover — same clip/spring choreography as the
	 * toolbar overflow menu.
	 */
	function renderManageControl() {
		return (
			<div className="absolute top-0 right-0 z-20 -translate-y-[calc(100%+0.5rem)]">
				<MorphPopover open={manageOpen} onOpenChange={setManageOpen}>
					<button
						type="button"
						aria-label="Widget options"
						title="Widget options"
						aria-haspopup="dialog"
						aria-expanded={manageOpen}
						onClick={() => setManageOpen((open) => !open)}
						className={cn(
							"speed-dial-widget-options flex size-8 items-center justify-center rounded-full text-[15px] outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-[var(--ktab-accent)] motion-reduce:transition-none",
							wallpaperText("primary"),
							"hover:bg-[color-mix(in_srgb,var(--foreground-on-wallpaper)_14%,transparent)]",
						)}
					>
						<Icon name="ellipsis" size={16} aria-hidden="true" />
					</button>
					<MorphPopoverContent
						side="bottom"
						align="end"
						sideOffset={8}
						className={cn(glassMenu(isLiquid, resolvedDark), "squircle")}
					>
						<button
							type="button"
							className={cn(
								"flex w-full items-center gap-2.5 text-left",
								glassDropdownItem(isLiquid, resolvedDark),
							)}
							onClick={() => {
								setManageOpen(false);
								onOpenSettings?.("widgets");
							}}
						>
							<Icon name="layout" size={14} aria-hidden="true" />
							Widget settings
						</button>
						<button
							type="button"
							className={cn(
								"flex w-full items-center gap-2.5 text-left text-destructive",
								glassDropdownItem(isLiquid, resolvedDark),
							)}
							onClick={() => {
								setManageOpen(false);
								hideAllWidgets();
							}}
						>
							<Icon name="x" size={14} aria-hidden="true" />
							Hide all widgets
						</button>
					</MorphPopoverContent>
				</MorphPopover>
			</div>
		);
	}

	return (
		<section
			aria-label="Widgets"
			className="speed-dial-widget-section relative flex flex-wrap items-center justify-center gap-3.5"
		>
			{orderedItems.map((item) => {
				const appearance = currentAppearance(item.id);
				const size = currentSize(item.id);
				return (
					<ContextMenu key={item.id}>
						<ContextMenuTrigger>
							<motion.div
								layout
								role="group"
								tabIndex={0}
								aria-label={`Move ${WIDGET_LABELS[item.id]} widget. Use left or right arrow keys to reorder.`}
								aria-description="Right-click for widget options."
								aria-keyshortcuts="ArrowLeft ArrowRight"
								transition={{
									layout: {
										duration: reducedMotion ? 0 : 0.22,
										ease: WIDGET_EASE,
									},
								}}
								className={cn(
									"speed-dial-widget-slot group/widget relative max-w-full touch-pan-y outline-none transition-[opacity,scale] duration-150 ease-out focus-visible:rounded-[var(--shape-section,22px)] focus-visible:ring-2 focus-visible:ring-[var(--ktab-accent)] focus-visible:ring-offset-2 motion-reduce:transition-none",
									// The lifted widget rides the drag layer at full strength;
									// only the vacated slot dims.
									draggingId === item.id && "opacity-80",
									dropTargetId === item.id &&
										"[&_[data-widget]]:ring-2 [&_[data-widget]]:ring-[var(--ktab-accent)]/70",
								)}
								data-widget-slot-id={item.id}
								data-local-context-menu="true"
								data-widget-dragging={
									draggingId === item.id ? "true" : undefined
								}
								onKeyDown={(event) => handleReorderKey(item.id, event)}
								onPointerDown={(event) => startPointerDrag(item.id, event)}
								onPointerMove={movePointerDrag}
								onPointerUp={finishPointerDrag}
								onPointerCancel={cancelPointerDrag}
								onLostPointerCapture={cancelPointerDrag}
							>
								{/* The drag layer is a plain div so the pointer-follow transform
								   never fights the slot's motion layout animation. */}
								<div
									className="speed-dial-widget-drag-layer"
									data-widget-drag-layer="true"
								>
									{item.content}
								</div>
								{item.id === orderedItems[orderedItems.length - 1]?.id
									? renderManageControl()
									: null}
							</motion.div>
						</ContextMenuTrigger>
						<ContextMenuContent
							ariaLabel={`${WIDGET_LABELS[item.id]} widget options`}
							className={cn(glassMenu(isLiquid, resolvedDark), "squircle")}
						>
							{!(item.id === "music" && size === "compact") ? (
								<ContextMenuSub>
									<ContextMenuSubTrigger className={menuItemClass}>
										<Icon name="sparkles" size={14} aria-hidden="true" />
										Appearance
									</ContextMenuSubTrigger>
									<ContextMenuSubContent
										ariaLabel="Appearance"
										className={cn(
											glassMenu(isLiquid, resolvedDark),
											"squircle",
										)}
									>
										<ContextMenuRadioGroup
											value={appearance}
											onValueChange={(value) =>
												updateAppearance(item.id, value)
											}
										>
											{APPEARANCE_OPTIONS[item.id].map((option) => (
												<ContextMenuRadioItem
													key={option.value}
													value={option.value}
													className={menuItemClass}
												>
													{option.label}
												</ContextMenuRadioItem>
											))}
										</ContextMenuRadioGroup>
									</ContextMenuSubContent>
								</ContextMenuSub>
							) : null}

							<ContextMenuSub>
								<ContextMenuSubTrigger className={menuItemClass}>
									<Icon name="layout" size={14} aria-hidden="true" />
									Size
								</ContextMenuSubTrigger>
								<ContextMenuSubContent
									ariaLabel="Size"
									className={cn(glassMenu(isLiquid, resolvedDark), "squircle")}
								>
									<ContextMenuRadioGroup
										value={size}
										onValueChange={(value) =>
											updateSize(item.id, value as WidgetSizePreference)
										}
									>
										<ContextMenuRadioItem
											value="compact"
											className={menuItemClass}
										>
											Compact
										</ContextMenuRadioItem>
										<ContextMenuRadioItem
											value="expanded"
											className={menuItemClass}
										>
											Expanded
										</ContextMenuRadioItem>
									</ContextMenuRadioGroup>
								</ContextMenuSubContent>
							</ContextMenuSub>

							{item.id === "weather" ? (
								<>
									<ContextMenuSeparator />
									<ContextMenuItem
										className={menuItemClass}
										onSelect={() => runSpecificAction(item.id)}
									>
										<Icon name="refresh" size={14} aria-hidden="true" />
										Refresh now
									</ContextMenuItem>
									<ContextMenuItem
										className={menuItemClass}
										onSelect={() => onOpenSettings?.("general")}
									>
										<Icon name="map-pin" size={14} aria-hidden="true" />
										Change city
									</ContextMenuItem>
								</>
							) : null}
							{item.id === "music" ? (
								<>
									<ContextMenuItem
										className={menuItemClass}
										onSelect={() => runSpecificAction(item.id)}
									>
										<Icon name="headphones" size={14} aria-hidden="true" />
										Change audio output
									</ContextMenuItem>
									<ContextMenuItem
										className={menuItemClass}
										onSelect={() =>
											requestWidgetAction("music", "open-media-source")
										}
									>
										<Icon name="external-link" size={14} aria-hidden="true" />
										Open player tab
									</ContextMenuItem>
								</>
							) : null}
							{item.id === "market" ? (
								<>
									<ContextMenuSeparator />
									<ContextMenuItem
										className={menuItemClass}
										onSelect={() => requestWidgetAction("market", "refresh")}
									>
										<Icon name="refresh" size={14} aria-hidden="true" />
										Refresh now
									</ContextMenuItem>
									<ContextMenuItem
										className={menuItemClass}
										onSelect={() => onOpenSettings?.("general")}
									>
										<Icon name="market" size={14} aria-hidden="true" />
										Manage assets
									</ContextMenuItem>
								</>
							) : null}
							{item.id === "github" ? (
								<>
									<ContextMenuSeparator />
									<ContextMenuItem
										className={menuItemClass}
										onSelect={() => requestWidgetAction("github", "refresh")}
									>
										<Icon name="refresh" size={14} aria-hidden="true" />
										Refresh now
									</ContextMenuItem>
									<ContextMenuSub>
										<ContextMenuSubTrigger className={menuItemClass}>
											<Icon name="palette" size={14} aria-hidden="true" />
											Heatmap colors
										</ContextMenuSubTrigger>
										<ContextMenuSubContent
											ariaLabel="Heatmap colors"
											className={cn(
												glassMenu(isLiquid, resolvedDark),
												"squircle",
											)}
										>
											<ContextMenuRadioGroup
												value={widgetSettings.github.palette}
												onValueChange={(value) =>
													updateGitHubPalette(value as GitHubHeatmapPalette)
												}
											>
												{GITHUB_PALETTES.map((palette) => (
													<ContextMenuRadioItem
														key={palette.value}
														value={palette.value}
														className={menuItemClass}
													>
														<span
															aria-hidden="true"
															className="squircle size-3 rounded-sm"
															style={{ backgroundColor: palette.color }}
														/>
														{palette.label}
													</ContextMenuRadioItem>
												))}
											</ContextMenuRadioGroup>
										</ContextMenuSubContent>
									</ContextMenuSub>
								</>
							) : null}

							<ContextMenuSeparator />
							<ContextMenuItem
								tone="destructive"
								className={cn(menuItemClass, "text-destructive")}
								onSelect={() => hideWidget(item.id)}
							>
								<Icon name="x" size={14} aria-hidden="true" />
								Hide widget
							</ContextMenuItem>
						</ContextMenuContent>
					</ContextMenu>
				);
			})}
			<p className="sr-only" aria-live="polite" aria-atomic="true">
				{announcement}
			</p>
		</section>
	);
}

/** Memoized: pager commits must not re-render the widget shelves. */
export const WidgetSection = memo(WidgetSectionImpl);
