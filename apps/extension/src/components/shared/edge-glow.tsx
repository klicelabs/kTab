"use client";

import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * Edge Glow — a Border Beam that orbits a rounded contour and
 * dissolves into the theme's own background.
 *
 * Three light layers share one registered angle, so they travel together and
 * never fall out of sync; a second, slower clock swells the whole stack so the
 * light never looks frozen between orbit passes:
 *
 * - `aura` is the full treatment: a far mist, a near bloom and the bright
 *   beam with its hot core. This is the Search zoom-out frame.
 * - `ring` is the beam alone, for a tighter edge accent elsewhere.
 *
 * Geometry is relative to the contour, never to a component: one gutter token
 * (`--edge-glow-gutter`) drives the spread, blur and beam width, and
 * `--edge-glow-inset` places the contour inside the element. Colors,
 * intensity, timing and the corner role all resolve from design tokens, so
 * every instance follows the theme and reduced-motion rules.
 *
 * Layers sit beneath the surface they outline. The surface covers the inside,
 * so the palette never tints content and every blur feathers outward freely.
 *
 * Visibility is opt-in: pass `active` for a standalone instance, or let an
 * ancestor state selector drive `[data-edge-glow-frame]` for the frame.
 */
export const edgeGlowVariants = cva("ktab-edge-glow", {
	variants: {
		variant: {
			aura: "ktab-edge-glow--aura",
			ring: "ktab-edge-glow--ring",
		},
	},
	defaultVariants: {
		variant: "aura",
	},
});

export interface EdgeGlowProps
	extends HTMLAttributes<HTMLDivElement>,
		VariantProps<typeof edgeGlowVariants> {
	/** Force visibility on/off. Omit to let a parent state selector decide. */
	active?: boolean;
}

export function EdgeGlow({
	className,
	variant = "aura",
	active,
	...props
}: EdgeGlowProps) {
	return (
		<div
			className={cn(edgeGlowVariants({ variant }), className)}
			data-active={active === undefined ? undefined : String(active)}
			aria-hidden="true"
			{...props}
		>
			{variant === "aura" && (
				<>
					<span className="ktab-edge-glow-aura">
						<span className="ktab-edge-glow-ring" />
					</span>
					<span className="ktab-edge-glow-bloom">
						<span className="ktab-edge-glow-ring" />
					</span>
				</>
			)}
			<span className="ktab-edge-glow-beam">
				<span className="ktab-edge-glow-ring" />
				<span className="ktab-edge-glow-ring ktab-edge-glow-specular" />
			</span>
		</div>
	);
}
