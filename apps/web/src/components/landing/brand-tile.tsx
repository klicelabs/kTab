import { cn } from "@ktab/ui/lib/utils";
import type { CSSProperties } from "react";

/**
 * The kTab brand tile — the app-icon plate the symbol sits on.
 *
 * One component so the hero, the navbar and any other surface render
 * the exact same shape: the corner radius follows the tile size (0.42,
 * a touch rounder than an app icon), and the symbol keeps its 0.6
 * width ratio at every size.
 *
 * The plate gradient and shadow stay as inline styles on purpose: the
 * multi-stop arbitrary-value class for this gradient is fragile to
 * scan/generate, and this is a single brand asset, not a theme token.
 */
export function BrandTile({
	size,
	className,
	style,
	elevated = true,
}: {
	size: number;
	className?: string;
	style?: CSSProperties;
	elevated?: boolean;
}) {
	return (
		<div
			className={cn(
				"ktab-squircle flex items-center justify-center ring-1 ring-white/16",
				className,
			)}
			style={{
				width: size,
				height: size,
				borderRadius: Math.round(size * 0.42),
				background:
					"linear-gradient(180deg, #22262c 0%, #14171c 58%, #101318 100%)",
				boxShadow: elevated
					? "0 18px 40px -12px rgb(0 0 0 / 0.65), 0 4px 12px rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.12)"
					: "0 4px 10px rgb(0 0 0 / 0.4), inset 0 1px 0 rgb(255 255 255 / 0.12)",
				...style,
			}}
		>
			{/* biome-ignore lint/performance/noImgElement: fixed-size brand mark */}
			<img
				src="/brand/ktab-symbol.png"
				alt=""
				width={Math.round(size * 0.6)}
				height={Math.round(size * 0.52)}
				style={{ width: size * 0.6, height: size * 0.52 }}
				draggable={false}
			/>
		</div>
	);
}
