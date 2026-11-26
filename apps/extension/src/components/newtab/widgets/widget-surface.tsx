import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../../lib/utils";
import type {
	MusicAppearance,
	WeatherAppearance,
	WidgetAppearance,
} from "../../../types";
import { GlassSurface } from "../toolbar/glass-surface";

export type WidgetName = "weather" | "market" | "github" | "music";
export type WidgetSize = "compact" | "expanded" | "tall";
export type WidgetSurfaceAppearance =
	| WidgetAppearance
	| WeatherAppearance
	| MusicAppearance;

export function WidgetSurface({
	appearance,
	name,
	size,
	className,
	children,
	photoBacked = false,
	...props
}: {
	appearance: WidgetSurfaceAppearance;
	name: WidgetName;
	size: WidgetSize;
	className?: string;
	children: ReactNode;
	/** True when a photo backdrop sits behind the content (Album Blur with artwork). */
	photoBacked?: boolean;
	"data-time"?: string;
	"data-condition"?: string;
} & Pick<
	HTMLAttributes<HTMLElement>,
	"onClick" | "onKeyDown" | "role" | "tabIndex" | "aria-expanded" | "aria-label"
>) {
	return (
		<GlassSurface
			{...props}
			appearanceOverride={appearance === "glass" ? "glass" : "flat"}
			variant="surface"
			shape="section"
			data-widget={name}
			data-widget-size={size}
			data-widget-appearance={appearance}
			data-photo-backed={photoBacked ? "" : undefined}
			className={cn(
				"dashboard-widget-card isolate flex shrink-0 flex-col items-stretch",
				appearance === "flat" || (appearance === "album-blur" && !photoBacked)
					? "text-flat-ink"
					: appearance === "glass"
						? "text-[var(--ktab-glass-foreground-primary)]"
						: "text-white",
				className,
			)}
		>
			{children}
		</GlassSurface>
	);
}
