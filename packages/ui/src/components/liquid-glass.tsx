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
 * Round 3: every product surface uses the ONE lib regular material, untinted
 * (`refract` and `tint` are accepted as deprecated props and ignored).
 * `floating` takes the lib's floating panel look (menus, popovers, search
 * results); the corner radius still comes from the --shape-* role class.
 *
 * Deprecated optics props from the removed glasscn engine are accepted and
 * ignored so external callers keep compiling; they never reach the DOM.
 */
export type LiquidGlassProps = HTMLAttributes<HTMLDivElement> & {
	/** @deprecated Ignored — every product surface uses the regular material. */
	refract?: boolean;
	/** Floating panel look (menus, popovers, dialogs, search results). */
	floating?: boolean;
	/** CSS colour laid over the live glass (alpha is the strength). */
	/** @deprecated Ignored — all surfaces use the regular material untinted. */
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
			refract: _refract,
			floating = false,
			tint: _tint,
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

		// ONE material family: every kTab surface uses the lib's regular frosted
		// material (round 3 unification — the old clear/refract tier read as a
		// different glass on search/toolbar/navbar). Roles differ only by the
		// optional wash (tint), floating panel look and the --shape-* radius.
		// `refract` is accepted for backwards compatibility and has no effect.
		const material = "regular";
		// Round 3: ONE material for every product surface — plain lib regular.
		// The per-role tint washes made search/toolbar/navbar read as a
		// different glass than widgets; they are deliberately ignored here.
		const live = useKtabGlassRegistration(
			element,
			true,
			{ material, floating },
			`${material}:${floating}:${geometryKey ?? ""}:${shape}`,
		);

		return (
			<div
				ref={setRefs}
				data-glass-material={live ? material : undefined}
				className={cn(
					"relative overflow-hidden text-[var(--ktab-glass-foreground-primary)]",
					// Pre-live fallback only; [data-ktab-glass-live] switches it off.
					"[backdrop-filter:blur(var(--ktab-glass-blur-clear))_saturate(var(--ktab-glass-saturation-clear))_brightness(var(--ktab-glass-brightness-clear))]",
					shape !== "none" && ktabShape(shape),
					className,
				)}
				style={style}
				{...props}
			>

				{children}
			</div>
		);
	},
);
