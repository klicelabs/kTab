import { LiquidGlass } from "@ktab/ui/components/liquid-glass";
import { glassVariantStyles } from "@ktab/ui/lib/glass-variants";
import { flatSurface } from "@ktab/ui/lib/surface";
import type { CSSProperties, HTMLAttributes } from "react";
import { cn } from "../lib/utils";
import {
	type GlassShape,
	type GlassTier,
	glassClearTint,
	glassShape,
	glassTierVariant,
} from "./glass";

type WidgetAppearance = "glass" | "flat";

export interface GlassAppearance {
	/** Liquid Glass vs Flat material. */
	isLiquid: boolean;
	/** Theme ink for the fallback veil and data attributes. */
	resolvedDark: boolean;
	/** Higher contrast promotes broad `surface` panels to the frosted menu recipe. */
	prefersContrastMore: boolean;
	/** Corner scale: changing it re-reads the element's `--shape-*` radius. */
	cornerScale: string;
}

export type KtabGlassSurfaceProps = HTMLAttributes<HTMLDivElement> &
	GlassAppearance & {
		/** Let an individual widget follow its saved material preference. */
		appearanceOverride?: WidgetAppearance;
		/** Semantic product role → lib material / floating mapping below. */
		variant?: GlassTier;
		/**
		 * Shared corner role. Defaults per role: hero → toolbar capsule,
		 * search → caller passes searchCollapsed/searchExpanded explicitly,
		 * everything else → section squircle. `none` is for a flush column.
		 * The same class feeds both the DOM box and the lib's radius read.
		 */
		shape?: GlassShape | "none";
		/** Flat-only: drop the Flat elevation (outer shadow). */
		shadowless?: boolean;
		/** Flat-only face tint (Settings sidebar etc.); ignored in Glass mode. */
		flatClassName?: string;
		/** @deprecated No visibility gating needed: the lib culls off-screen surfaces. */
		observeBackdrop?: boolean;
		/**
		 * @deprecated Former glasscn optics input. The lib variant mapping
		 * replaced it; accepted so existing callers keep compiling.
		 */
		glassParams?: unknown;
	};

/** Default corner role per semantic Glass role (concentricity by contract). */
const ROLE_SHAPE: Record<GlassTier, GlassShape> = {
	hero: "toolbar",
	toolbar: "toolbar",
	surface: "section",
	nested: "control",
	search: "searchExpanded",
	menu: "section",
	sidebar: "section",
	tooltip: "control",
	tile: "surface",
};

/** Roles that take the lib's floating panel look. */
const FLOATING_ROLES: ReadonlySet<GlassTier> = new Set<GlassTier>([
	"search",
	"menu",
	"tooltip",
]);

/**
 * The single material entry point for product chrome — `KtabGlassSurface`.
 *
 * Variant mapping (the lib-only contract):
 *   hero / toolbar                → material `clear` + role wash tint
 *                                   (glassClearTint), flush
 *   search / menu / tooltip       → material `regular`, floating panel
 *   surface / sidebar / tile /    → material `regular`, flush
 *   nested
 *   Flat / widget flat            → flat tokens, no scene registration
 *
 * The lib is the ONLY material while live: the fallback recipe classes the
 * surface carries paint before registration (and when no scene exists) and
 * are neutralised by `[data-ktab-glass-live]` (globals.css) — so the DOM
 * root never draws a second card, border or bevel behind the lib canvas.
 * Corner radius comes from the shape role class (`--shape-*`), which the lib
 * reads from the live element.
 */
export function GlassSurface({
	className,
	children,
	variant = "hero",
	shape,
	shadowless = false,
	flatClassName,
	observeBackdrop: _observeBackdrop,
	appearanceOverride,
	style,
	isLiquid: hostIsLiquid = false,
	resolvedDark = false,
	prefersContrastMore = false,
	cornerScale = "soft",
	glassParams: _glassParams,
	...props
}: KtabGlassSurfaceProps) {
	const isLiquid = appearanceOverride
		? appearanceOverride === "glass"
		: hostIsLiquid;
	const effectiveVariant: GlassTier =
		prefersContrastMore && variant === "surface" ? "menu" : variant;
	const glassVariant = glassTierVariant(effectiveVariant);
	const resolvedShape = shape ?? ROLE_SHAPE[variant];
	const surfaceClassName = cn(
		"flex items-center",
		resolvedShape === "none" ? "rounded-none" : glassShape(resolvedShape),
		(variant === "hero" || variant === "toolbar") && "shadow-none",
		className,
	);

	if (isLiquid) {
		const refract = glassVariant === "liquid-refract";
		return (
			<LiquidGlass
				{...props}
				floating={FLOATING_ROLES.has(effectiveVariant)}
				refract={refract}
				tint={
					refract
						? glassClearTint(effectiveVariant === "toolbar" ? "toolbar" : "hero")
						: undefined
				}
				shape={resolvedShape}
				geometryKey={cornerScale}
				data-glass-role={variant}
				data-glass-tone={resolvedDark ? "dark" : "light"}
				className={cn(surfaceClassName, glassVariantStyles[glassVariant])}
				style={style as CSSProperties}
			>
				{children}
			</LiquidGlass>
		);
	}

	return (
		<div
			{...props}
			data-glass-role={variant}
			data-glass-tone={resolvedDark ? "dark" : "light"}
			className={cn(
				surfaceClassName,
				flatSurface("floating"),
				shadowless && "shadow-none",
				flatClassName,
			)}
			style={style}
		>
			{children}
		</div>
	);
}

/**
 * Canonical product name for the shared material primitive.
 */
export const KtabGlassSurface = GlassSurface;
