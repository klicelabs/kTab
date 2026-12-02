"use client";

import { cn } from "@ktab/ui/lib/utils";
import { useId } from "react";

/**
 * Pure vector kTab mark (three tilted stacked layers: blue/cyan, indigo/violet,
 * orange/amber). Supports an optional draw-on / settle entrance using CSS
 * stroke-dashoffset (`pathLength="1"`) that honors `prefers-reduced-motion`.
 *
 * The mark is rendered more than once per page, so every gradient id is scoped
 * to this instance; without that, the second mark inherits the first one's ids.
 */
export function KtabSymbol({
	className,
	animate = false,
	size = 28,
}: {
	className?: string;
	animate?: boolean;
	size?: number;
}) {
	const height = Math.round((size * 318) / 372);
	const instance = useId().replace(/[^a-zA-Z0-9_-]/g, "");
	const top = `ktab-layer-top-${instance}`;
	const mid = `ktab-layer-mid-${instance}`;
	const bot = `ktab-layer-bot-${instance}`;

	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 372 318"
			width={size}
			height={height}
			aria-hidden="true"
			className={cn("shrink-0 overflow-visible", className)}
		>
			<defs>
				<linearGradient id={top} x1="0%" y1="65%" x2="100%" y2="25%">
					<stop offset="0%" stopColor="#0066FF" />
					<stop offset="55%" stopColor="#009CFF" />
					<stop offset="100%" stopColor="#00ECFF" />
				</linearGradient>
				<linearGradient id={mid} x1="0%" y1="65%" x2="100%" y2="25%">
					<stop offset="0%" stopColor="#4348FF" />
					<stop offset="55%" stopColor="#6D28FF" />
					<stop offset="100%" stopColor="#E639FF" />
				</linearGradient>
				<linearGradient id={bot} x1="0%" y1="65%" x2="100%" y2="25%">
					<stop offset="0%" stopColor="#FF521B" />
					<stop offset="55%" stopColor="#FF9500" />
					<stop offset="100%" stopColor="#FFD21F" />
				</linearGradient>
			</defs>

			<g className={animate ? "ktab-svg-layer ktab-svg-layer-3" : undefined}>
				<path
					d="M 78 228 L 326 164 C 348 158 360 172 350 192 L 326 238 C 318 252 304 260 286 265 L 72 308 C 48 313 36 296 48 276 L 60 250 C 66 238 70 230 78 228 Z"
					fill={`url(#${bot})`}
					pathLength={1}
					stroke={`url(#${bot})`}
					strokeWidth={animate ? 3 : 0}
					className={animate ? "ktab-svg-stroke" : undefined}
				/>
			</g>
			<g className={animate ? "ktab-svg-layer ktab-svg-layer-2" : undefined}>
				<path
					d="M 56 152 L 304 88 C 326 82 338 96 328 116 L 304 162 C 296 176 282 184 264 189 L 50 232 C 26 237 14 220 26 200 L 38 174 C 44 162 48 154 56 152 Z"
					fill={`url(#${mid})`}
					pathLength={1}
					stroke={`url(#${mid})`}
					strokeWidth={animate ? 3 : 0}
					className={animate ? "ktab-svg-stroke" : undefined}
				/>
			</g>
			<g className={animate ? "ktab-svg-layer ktab-svg-layer-1" : undefined}>
				<path
					d="M 50 76 L 260 18 C 282 12 294 26 284 46 L 262 90 C 254 104 240 112 222 117 L 44 152 C 20 157 8 140 20 120 L 32 96 C 38 84 42 78 50 76 Z"
					fill={`url(#${top})`}
					pathLength={1}
					stroke={`url(#${top})`}
					strokeWidth={animate ? 3 : 0}
					className={animate ? "ktab-svg-stroke" : undefined}
				/>
			</g>
		</svg>
	);
}
