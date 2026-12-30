"use client";

import {
	type FrostGlassVariantProp,
	glassVariantStyles,
} from "@ktab/ui/lib/glass-variants";
import { type KtabShapeName, ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";

import { ButtonGroup } from "./button-group";
import { LiquidGlass, type LiquidGlassProps } from "./liquid-glass";

type GlassButtonGroupProps = React.ComponentProps<typeof ButtonGroup> &
	FrostGlassVariantProp & {
		/**
		 * Corner role for the whole group. Applied to the refractive surface
		 * AND to the ButtonGroup, so the surface and the outer ends of its
		 * segments resolve to the same geometry. Defaults to the grouped
		 * toolbar capsule.
		 */
		shape?: KtabShapeName;
		/** Extra classes applied to the outer LiquidGlass surface only. */
		surfaceClassName?: string;
		/** Optical recipe forwarded to the refractive surface (e.g. global Glass intensity). */
		liquidProps?: Omit<LiquidGlassProps, "children" | "shape">;
	};

/**
 * Grouped button material: one clear lib surface behind the group (tint +
 * shape read from the shared role) while ButtonGroup owns segment clipping
 * and focus order. The segments stay transparent so the lib is the only
 * material; hover/active washes are content-level tints above the glass.
 */
function GlassButtonGroup({
	className,
	glassVariant = "liquid-refract",
	shape = "toolbarGroup",
	surfaceClassName,
	liquidProps,
	children,
	...props
}: GlassButtonGroupProps) {
	const groupShape = ktabShape(shape);

	if (glassVariant === "liquid-refract") {
		return (
			<LiquidGlass
				{...liquidProps}
				// Toolbar capsules take the clear material + the toolbar wash
				// (lib per-surface tint; CSS var so it follows Light/Dark live).
				tint={
					liquidProps?.tint ?? "var(--ktab-glass-clear-toolbar-tint)"
				}
				shape={shape}
				className={cn("w-fit", surfaceClassName, liquidProps?.className)}
			>
				<ButtonGroup
					data-slot="glass-button-group"
					data-glass-variant={glassVariant}
					className={cn(groupShape, "bg-transparent text-[var(--ktab-glass-foreground-primary)]", className)}
					{...props}
				>
					{children}
				</ButtonGroup>
			</LiquidGlass>
		);
	}

	return (
		<ButtonGroup
			data-slot="glass-button-group"
			data-glass-variant={glassVariant}
			className={cn(
				groupShape,
				glassVariantStyles[glassVariant],
				"text-[var(--ktab-glass-foreground-primary)]",
				className,
			)}
			{...props}
		>
			{children}
		</ButtonGroup>
	);
}

export { GlassButtonGroup };
