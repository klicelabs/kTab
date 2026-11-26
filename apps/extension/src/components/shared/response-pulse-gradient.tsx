"use client";

import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * A thin animated gradient contour with a contained outer glow. Colors, widths
 * and timing all come from design tokens (see tokens.css), so every instance
 * follows the product's theme and reduced-motion rules.
 *
 * - `aura` paints both the line on the contour and a soft glow just outside it
 *   (the search zoom-out frame does this); the glow fades into the theme's own
 *   background before the screen edges.
 * - `ring` keeps only the line, for reuse as an edge accent elsewhere.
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
			<span className="ktab-response-pulse-glow" />
			<span className="ktab-response-pulse-line" />
		</div>
	);
}
