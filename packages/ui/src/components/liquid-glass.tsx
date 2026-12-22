"use client";

import { type KtabShapeName, ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { useKtabGlassRegistration } from "@ktab/ui/product/glass-registration";
import {
	type CSSProperties,
	forwardRef,
	type HTMLAttributes,
	useCallback,
	useState,
} from "react";

/** Keep every glass surface inside the app's blur budget (CSS fallback). */
export const MAX_LIQUID_GLASS_BLUR = 12;
/** Kept exports for the removed SVG lens era; the fallback clamps to this. */
export const MAX_LIQUID_GLASS_REFRACTION = 48;

/**
 * Adapter over the `@moerat/liquid-glass` engine (WebGL2 worker refraction).
 *
 * This file used to be the vendored glasscn engine (SVG displacement map
 * through `backdrop-filter`, Chromium-only refraction). The engine is gone:
 * the component now renders the same surface div and, while a
 * `KtabGlassScene` is mounted, registers that div as a live moerat surface
 * (role radii come from the element's own `border-radius`, so the `--shape-*`
 * squircle contract is untouched). `refract` selects the lib material:
 * `clear` (sharp centre, bending rim — the old lens tiers) vs `regular`
 * (frosted — the old calm CSS tiers). Without a scene (Flat page regions,
 * popup, no-WebGL2 engines) the div keeps the CSS fallback material:
 * `blur + 2px` cushion inside the same 12px ceiling.
 *
 * `blur` / `refraction` / `saturation` / `brightness` / `bezel` remain the
 * public recipe; with a live scene the lib has no per-surface equivalents
 * (its frost/rim is fixed per material, scene tint amount carries the
 * global Glass intensity), so they only shape the fallback. The hairline
 * rim span likewise renders only until the surface goes live — the lib
 * draws its own rim bevel on the canvas.
 */
export type LiquidGlassProps = HTMLAttributes<HTMLDivElement> & {
	/** Live-refractive (clear) material vs calm frosted material. */
	refract?: boolean;
	/** Extra blur mixed into the CSS fallback backdrop-filter, px. */
	blur?: number;
	/** @deprecated No displacement scale in the moerat engine; fallback only. */
	refraction?: number;
	/**
	 * @deprecated Texture size belonged to the removed SVG lens.
	 * Accepted for backwards-compatibility but has no effect.
	 */
	mapSize?: number;
	/** @deprecated Bezel fraction belonged to the removed SVG lens. */
	bezel?: number;
	/** Backdrop saturation (CSS fallback). */
	saturation?: number;
	/**
	 * Backdrop brightness (CSS fallback). Dark-on-wallpaper heroes pull this
	 * below 1 for white-ink contrast; Light stays near 1. Clamped 0.5…1.2
	 * at the material boundary.
	 */
	brightness?: number;
	/**
	 * Corner role for the glass surface. Defaults to the generic `surface`
	 * role, but a consumer that owns a stronger geometry contract (a toolbar
	 * capsule, an icon chip) must pass its own role here.
	 *
	 * This is a prop rather than something the consumer appends through
	 * `className` on purpose: the corner roles are plain CSS classes, so two of
	 * them landing on one element would both apply and only the stylesheet
	 * order would decide which one rendered. Passing the role in keeps exactly
	 * one shape on the surface. Use `"none"` for a caller that supplies its own.
	 */
	shape?: KtabShapeName | "none";
	/**
	 * Opaque value that changes whenever the surface's corner geometry can
	 * change without a resize (e.g. the corner-scale token). The surface is
	 * re-registered when it changes so the lib re-reads the settled radius.
	 */
	geometryKey?: string | number;
	/** Floating panel look (menus, popovers, dialogs) on the moerat surface. */
	floating?: boolean;
	/**
	 * CSS color laid over the live glass (alpha is the strength). This is
	 * the live intensity carrier for clear surfaces (`glassClearTint`):
	 * changing it updates the registered surface in place, no remount.
	 */
	tint?: string;
};

export const LiquidGlass = forwardRef<HTMLDivElement, LiquidGlassProps>(
	function LiquidGlass(
		{
			refract = true,
			blur = 3,
			refraction: _refraction,
			mapSize: _mapSize,
			bezel: _bezel,
			saturation = 1.28,
			brightness = 1,
			shape = "surface",
			geometryKey,
			floating = false,
			tint,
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

		// `blur`/`brightness`/`saturation` are public API, so clamp them at
		// the material boundary. The fallback adds a small optical cushion,
		// but must stay inside the same cap as the old lens path.
		const effectiveBlur = Math.min(MAX_LIQUID_GLASS_BLUR, Math.max(0, blur));
		const effectiveBrightness = Math.min(1.2, Math.max(0.5, brightness));
		const backdropFilter =
			!live && refract
				? `blur(${Math.min(MAX_LIQUID_GLASS_BLUR, effectiveBlur + 2)}px) saturate(${saturation}) brightness(${effectiveBrightness})`
				: undefined;

		return (
			<div
				ref={setRefs}
				data-glass-material={live ? material : undefined}
				className={cn(
					"relative overflow-hidden bg-white/[0.04] text-[var(--ktab-glass-foreground-primary)] dark:bg-black/[0.06]",
					shape !== "none" && ktabShape(shape),
					className,
				)}
				style={
					{
						...style,
						...(backdropFilter
							? { backdropFilter, WebkitBackdropFilter: backdropFilter }
							: {}),
					} as CSSProperties
				}
				{...props}
			>
				{children}
				{!live && (
					<span
						aria-hidden
						// `rounded-[inherit]` copies the radius, and `ktab-corner-inherit`
						// copies `corner-shape` (which is NOT an inherited property).
						// Without the second one the hairline rim traces a circular arc while
						// the surface itself is a squircle, and the control appears to have
						// two different outlines. The live moerat canvas draws its own rim,
						// so this fallback hairline only renders until registration.
						className="ktab-corner-inherit pointer-events-none absolute inset-0 rounded-[inherit]"
						style={{
							// Rim thickness, overridable per-consumer via --liquid-glass-rim-width.
							padding: "var(--liquid-glass-rim-width, 0.5px)",
							background:
								// iOS 27 liquid-glass rim. Each gradient runs ALONG its edges and
								// fades to nothing at the corners, uniform in between:
								//   - to right  → white streak on the top + bottom runs
								//   - to bottom → dark streak on the left + right runs
								// Streak colors are overridable per-consumer via the
								// --liquid-glass-rim-light / --liquid-glass-rim-dark variables;
								// --liquid-glass-rim-fade sets how far from each corner the
								// streak takes to reach full strength (smaller = longer streak).
								"linear-gradient(to right, rgba(255,255,255,0), var(--liquid-glass-rim-light, rgba(255,255,255,0.25)) var(--liquid-glass-rim-fade, 18%), var(--liquid-glass-rim-light, rgba(255,255,255,0.25)) calc(100% - var(--liquid-glass-rim-fade, 18%)), rgba(255,255,255,0)), " +
								"linear-gradient(to bottom, rgba(0,0,0,0), var(--liquid-glass-rim-dark, rgba(0,0,0,0.2)) var(--liquid-glass-rim-fade, 18%), var(--liquid-glass-rim-dark, rgba(0,0,0,0.2)) calc(100% - var(--liquid-glass-rim-fade, 18%)), rgba(0,0,0,0))",
							WebkitMask:
								"linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
							WebkitMaskComposite: "xor",
							mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
						}}
					/>
				)}
			</div>
		);
	},
);
