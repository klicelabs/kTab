"use client";

import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * Response Pulse Gradient — a Border Beam that orbits a rounded contour and
 * dissolves into the theme's own background.
 *
 * Three light layers share one registered angle, so they travel together and
 * never fall out of sync:
 *
 * - `aura` is the full treatment: a far mist, a near bloom and the hairline
 *   beam with its hot core. This is the Search zoom-out frame.
 * - `ring` is the beam alone, for a tighter edge accent elsewhere.
 *
 * Geometry is relative to the contour, never to a component: one gutter token
 * (`--response-pulse-gutter`) drives the spread, blur and beam width, and
 * `--response-pulse-inset` places the contour inside the element. Colors,
 * intensity, timing and the corner role all resolve from design tokens, so
 * every instance follows the theme and reduced-motion rules.
 *
 * Layers sit beneath the surface they outline. The surface covers the inside,
 * so the palette never tints content and every blur feathers outward freely.
 *
 * Visibility is opt-in: pass `active` for a standalone instance, or let an
 * ancestor state selector drive `[data-response-pulse-frame]` for the frame.
 */
export const responsePulseGradientVariants = cva("ktab-response-pulse", {
	variants: {
		variant: {
			aura: "ktab-response-pulse--aura",
			ring: "ktab-response-pulse--ring",
		},
	},
	defaultVariants: {
		variant: "aura",
	},
});

export interface ResponsePulseGradientProps
	extends HTMLAttributes<HTMLDivElement>,
		VariantProps<typeof responsePulseGradientVariants> {
	/** Force visibility on/off. Omit to let a parent state selector decide. */
	active?: boolean;
}

export function ResponsePulseGradient({
	className,
	variant = "aura",
	active,
	...props
}: ResponsePulseGradientProps) {
	return (
		<div
			className={cn(responsePulseGradientVariants({ variant }), className)}
			data-active={active === undefined ? undefined : String(active)}
			aria-hidden="true"
			{...props}
		>
			{variant === "aura" && (
				<>
					<span className="ktab-response-pulse-aura">
						<span className="ktab-response-pulse-ring" />
					</span>
					<span className="ktab-response-pulse-bloom">
						<span className="ktab-response-pulse-ring" />
					</span>
				</>
			)}
			<span className="ktab-response-pulse-beam">
				<span className="ktab-response-pulse-ring" />
				<span className="ktab-response-pulse-ring ktab-response-pulse-specular" />
			</span>
		</div>
	);
}
