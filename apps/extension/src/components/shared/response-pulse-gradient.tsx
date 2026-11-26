"use client";

import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * A diffuse, animated gradient halo with no hard border stroke. Colors, blur
 * and timing all come from design tokens (see tokens.css), so every instance
 * follows the product's theme and reduced-motion rules.
 *
 * - `aura` is a broad halo that emanates from the contour and dissolves into
 *   the theme's own background (the search zoom-out frame does this).
 * - `ring` is a tighter glow for reuse as an edge accent elsewhere.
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
		</div>
	);
}
