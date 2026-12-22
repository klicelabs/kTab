import {
	ContextMenu,
	ContextMenuCheckboxItem,
	ContextMenuContent,
	ContextMenuTrigger,
} from "@ktab/ui/components/motion/context-menu";
import {
	glassDropdownItem,
	glassMenu,
	HERO_TEXT_SHADOW,
	wallpaperText,
} from "@ktab/ui/product/glass";
import { memo } from "react";
import { useClock } from "../../hooks/use-clock";
import { cn } from "../../lib/utils";
import { useSetupStore } from "../../stores/setup-store";
import { useAppearance } from "./appearance-provider";

function ClockWidgetImpl() {
	const {
		time,
		date,
		greeting,
		clockVisible,
		dateVisible,
		greetingVisible,
		visible,
	} = useClock();
	// User-configurable clock scale (100 = base 56px).
	const clockSize = useSetupStore((s) => s.settings.clock.size);
	const dateSize = useSetupStore((s) => s.settings.clock.dateSize);
	const greetingSize = useSetupStore((s) => s.settings.greeting.size);
	// Long-press/right-click menu over the hero readout: the four display
	// toggles that live in Settings > Widgets, reachable without opening
	// Settings on touch. Same nested update actions as the settings pane.
	const { isLiquid, resolvedDark } = useAppearance();
	const clockEnabled = useSetupStore((s) => s.settings.clock.enabled);
	const format24 = useSetupStore((s) => s.settings.clock.format24);
	const showSeconds = useSetupStore((s) => s.settings.clock.showSeconds);
	const dateEnabled = useSetupStore((s) => s.settings.clock.dateEnabled);
	const greetingEnabled = useSetupStore((s) => s.settings.greeting.enabled);
	const updateClock = useSetupStore((s) => s.updateClock);
	const updateGreeting = useSetupStore((s) => s.updateGreeting);
	const backgroundType = useSetupStore((s) => s.settings.background.type);
	// Layered depth (core-tab reading): over a photo wallpaper the time
	// sits behind authored foreground ridges. Solid, gradient and
	// no-wallpaper surfaces keep the flat readout — no fake scene over a
	// surface that has no picture to sit in.
	const layeredDepth =
		backgroundType === "image" || backgroundType === "pexels";

	if (!visible) return null;

	const timeFontSize = `${Math.round((56 * (clockSize || 100)) / 100)}px`;
	const dateFontSize = `${Math.round((20 * (dateSize || 100)) / 100)}px`;
	const greetingFontSize = `${Math.round((34 * (greetingSize || 100)) / 100)}px`;

	const itemClass = glassDropdownItem(isLiquid, resolvedDark, {
		pillOwned: true,
	});
	const readout = (
		<div
			data-local-context-menu
			data-clock-depth={layeredDepth ? "layered" : "flat"}
			className="clock-widget flex flex-col items-center"
		>
			{clockVisible || dateVisible ? (
				<div className="clock-readout flex flex-col items-center gap-[var(--speed-dial-space-tight)]">
					{dateVisible ? (
						<span
							className={cn(
								wallpaperText("secondary"),
								"clock-date font-semibold leading-[1.15] tracking-[-0.015em]",
							)}
							style={{ fontSize: dateFontSize, textShadow: HERO_TEXT_SHADOW }}
						>
							{date}
						</span>
					) : null}
					{clockVisible ? (
						<span
							className="clock-time-stage"
							style={{ fontSize: timeFontSize }}
						>
							<span
								className={cn(
									wallpaperText("primary"),
									"clock-time font-semibold leading-[0.88] tracking-[-0.055em]",
								)}
								// Layered mode clips the glyphs to a gradient and
								// paints its halo with a CSS drop-shadow instead
								// (see product.css); the flat readout keeps the
								// shared hero text shadow.
								style={
									layeredDepth
										? undefined
										: { textShadow: HERO_TEXT_SHADOW }
								}
							>
								{time}
							</span>
							{layeredDepth ? (
								<svg
									className="clock-depth-foreground"
									aria-hidden="true"
									focusable="false"
									viewBox="0 0 320 64"
									preserveAspectRatio="none"
								>
									<path
										className="clock-depth-ridge-far"
										d="M0 26 C30 14 45 16 70 22 C95 28 105 38 130 42 C150 45 170 45 190 41 C210 37 225 32 245 24 C270 14 295 12 320 20 L320 64 L0 64 Z"
									/>
									<path
										className="clock-depth-ridge-near"
										d="M0 38 C40 28 70 34 105 42 C140 50 175 50 210 44 C245 38 275 30 320 34 L320 64 L0 64 Z"
									/>
								</svg>
							) : null}
						</span>
					) : null}
				</div>
			) : null}
			{greetingVisible ? (
				<span
					className={cn(
						wallpaperText("primary"),
						"clock-greeting font-semibold leading-[1.06] tracking-[-0.04em]",
						(clockVisible || dateVisible) &&
							"mt-[var(--speed-dial-space-medium)]",
					)}
					style={{ fontSize: greetingFontSize, textShadow: HERO_TEXT_SHADOW }}
				>
					{greeting}
				</span>
			) : null}
		</div>
	);

	return (
		<ContextMenu>
			<ContextMenuTrigger>{readout}</ContextMenuTrigger>
			<ContextMenuContent className={glassMenu(isLiquid, resolvedDark)}>
				{clockEnabled ? (
					<>
						<ContextMenuCheckboxItem
							className={itemClass}
							checked={format24}
							onCheckedChange={(checked) => updateClock({ format24: checked })}
						>
							24-hour time
						</ContextMenuCheckboxItem>
						<ContextMenuCheckboxItem
							className={itemClass}
							checked={showSeconds}
							onCheckedChange={(checked) =>
								updateClock({ showSeconds: checked })
							}
						>
							Show seconds
						</ContextMenuCheckboxItem>
					</>
				) : null}
				<ContextMenuCheckboxItem
					className={itemClass}
					checked={dateEnabled}
					onCheckedChange={(checked) => updateClock({ dateEnabled: checked })}
				>
					Show date
				</ContextMenuCheckboxItem>
				<ContextMenuCheckboxItem
					className={itemClass}
					checked={greetingEnabled}
					onCheckedChange={(checked) => updateGreeting({ enabled: checked })}
				>
					Show greeting
				</ContextMenuCheckboxItem>
			</ContextMenuContent>
		</ContextMenu>
	);
}

/** Memoized: the clock ticks via its own hook; parent rerenders (pager
 * commits, folder changes) must not re-render the hero readout. */
export const ClockWidget = memo(ClockWidgetImpl);
