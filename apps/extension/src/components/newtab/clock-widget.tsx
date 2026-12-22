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
							className={cn(
								wallpaperText("primary"),
								"clock-time font-semibold leading-[0.88] tracking-[-0.055em]",
							)}
							style={{ fontSize: timeFontSize, textShadow: HERO_TEXT_SHADOW }}
						>
							{time}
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
