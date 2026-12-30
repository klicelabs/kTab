"use client";

import { type KtabShapeName, ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { useKtabGlassRegistration } from "@ktab/ui/product/glass-registration";
import {
	forwardRef,
	type HTMLAttributes,
	useCallback,
	useState,
} from "react";

/** Kept as a public constant for consumers that still clamp fallback blur. */
export const MAX_LIQUID_GLASS_BLUR = 12;
/** @deprecated The SVG lens era export; kept so imports do not break. */
export const MAX_LIQUID_GLASS_REFRACTION = 48;

/**
 * Adapter over the `@moerat/liquid-glass` engine (WebGL2 worker refraction).
 *
 * Renders the surface element and registers it with the page scene. The lib
 * is the ONLY material: while live, the root's legacy glass classes are
 * switched off by `[data-ktab-glass-live]` (globals.css) and the lib draws
 * the body, rim and shadow on its canvas from the element's own box — the
 * corner radius comes from the `ktabShape()` role class, so the product's
 * `--shape-*` tokens stay the single corner source.
 *
 * `refract` maps to the lib material: `clear` (sharp centre, bending rim) for
 * the hero/toolbar pills, `regular` (frosted) for panels. `floating` takes
 * the lib's floating panel look (menus, popovers, search results). `tint` is
 * the lib's per-surface CSS colour overlay — used by clear surfaces to carry
 * the role wash (see `glassClearTint` in product/glass.ts).
 *
 * Deprecated optics props from the removed glasscn engine are accepted and
 * ignored so external callers keep compiling; they never reach the DOM.
 */
export type LiquidGlassProps = HTMLAttributes<HTMLDivElement> & {
	/** Clear (refractive) material vs regular frosted material. */
	refract?: boolean;
	/** Floating panel look (menus, popovers, dialogs, search results). */
	floating?: boolean;
	/** CSS colour laid over the live glass (alpha is the strength). */
	tint?: string;
	/**
	 * Corner role for the glass surface. Defaults to the generic `surface`
	 * role. The role class sets the element's border-radius, which the lib
	 * reads as its corner geometry — one token for both.
	 */
	shape?: KtabShapeName | "none";
	/**
	 * Opaque value that changes whenever the corner geometry can change
	 * without a resize (the Corner rounding preference): the registered
	 * surface updates in place and re-reads its border-radius.
	 */
	geometryKey?: string | number;
	/** @deprecated Ignored — former glasscn optics. */
	blur?: number;
	/** @deprecated Ignored — former glasscn optics. */
	refraction?: number;
	/** @deprecated Ignored — former glasscn texture size. */
	mapSize?: number;
	/** @deprecated Ignored — former glasscn optics. */
	bezel?: number;
	/** @deprecated Ignored — former glasscn optics. */
	saturation?: number;
	/** @deprecated Ignored — former glasscn optics. */
	brightness?: number;
};

export const LiquidGlass = forwardRef<HTMLDivElement, LiquidGlassProps>(
	function LiquidGlass(
		{
			refract = true,
			floating = false,
			tint,
			shape = "surface",
			geometryKey,
			blur: _blur,
			refraction: _refraction,
			mapSize: _mapSize,
			bezel: _bezel,
			saturation: _saturation,
			brightness: _brightness,
			className,
			style,
			children,
			...props
		},
		ref,
	) {
		const [element, setElement] = useState<HTMLDivElement | null>(null);
		const setRefs = useCallback(
			(node: HTMLDivElement | null) => {
				setElement(node);
				if (typeof ref === "function") ref(node);
				else if (ref) ref.current = node;
			},
			[ref],
		);

		const material = refract ? "clear" : "regular";
		const live = useKtabGlassRegistration(
			element,
			true,
			{ material, floating, tint: refract ? tint : undefined },
			`${material}:${floating}:${geometryKey ?? ""}:${shape}:${tint ?? ""}`,
		);

		return (
			<div
				ref={setRefs}
				data-glass-material={live ? material : undefined}
				className={cn(
					"relative overflow-hidden text-[var(--ktab-glass-foreground-primary)]",
					refract &&
						"[backdrop-filter:blur(var(--ktab-glass-blur-clear))_saturate(var(--ktab-glass-saturation-clear))_brightness(var(--ktab-glass-brightness-clear))]",
					refract && !tint && "bg-[var(--ktab-glass-clear-hero-tint)]",
					shape !== "none" && ktabShape(shape),
					className,
				)}
				style={{
					...(refract && tint ? { background: tint } : undefined),
					...style,
				}}
				{...props}
			>
				{children}
			</div>
		);
	},
);
