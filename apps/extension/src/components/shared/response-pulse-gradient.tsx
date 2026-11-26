"use client";

import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * A soft, continuously flowing gradient glow. The palette, blur and timing all
 * come from design tokens (see tokens.css), so every instance shares the same
 * authored aura and follows the product's motion/reduced-motion rules.
 *
 * - `aura` floods its box — pair it with an opaque surface in front so only the
 *   surrounding band remains visible (the search zoom-out frame does this).
 * - `ring` keeps the flow hugging the edges through a content-box mask.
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
			<span />
		</div>
	);
}
