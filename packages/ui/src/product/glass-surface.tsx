import {
	LiquidGlass,
	MAX_LIQUID_GLASS_BLUR,
} from "@ktab/ui/components/liquid-glass";
import { glassVariantStyles } from "@ktab/ui/lib/glass-variants";
import { flatSurface } from "@ktab/ui/lib/surface";
import {
	type CSSProperties,
	type HTMLAttributes,
	useEffect,
	useRef,
} from "react";
import { cn } from "../lib/utils";
import {
	type GlassShape,
	type GlassTier,
	glassClearTint,
	glassIntensityParams,
	glassLensVeil,
	glassLiquidProps,
	glassShape,
	glassTierVariant,
} from "./glass";
import { observeBackdropVisibility } from "./visible-backdrops";

type WidgetAppearance = "glass" | "flat";

export interface GlassAppearance {
	/** Liquid Glass vs Flat material. */
	isLiquid: boolean;
	/** Theme ink for the lens veil and data attributes. */
	resolvedDark: boolean;
	/** Higher contrast promotes broad `surface` panels to the dense tier. */
	prefersContrastMore: boolean;
	/** Corner scale drives the SVG lens geometry key. */
	cornerScale: string;
	/** Resolved optics from the shared intensity recipe. */
	glassParams?: ReturnType<typeof glassIntensityParams>;
}

export type KtabGlassSurfaceProps = HTMLAttributes<HTMLDivElement> &
	GlassAppearance & {
		/** Let an individual widget follow its saved material preference. */
		appearanceOverride?: WidgetAppearance;
		/** Product intent mapped to a glasscn material tier. */
		variant?: GlassTier;
		/**
		 * Shared corner role. Defaults per role: hero → toolbar capsule,
		 * search → caller passes searchCollapsed/searchExpanded explicitly,
		 * everything else → section squircle. `none` is for a flush column
		 * inside an already-clipped window.
		 */
		shape?: GlassShape | "none";
		/**
		 * Drop the Flat elevation (outer shadow) and keep only the face wash.
		 * Toolbar clusters (Tabbar shell) opt out — they sit on the wallpaper
		 * like macOS controls, never floating above it. Floating panels such as
		 * the Search overlay keep the default elevation.
		 */
		shadowless?: boolean;
		/**
		 * Flat-only face tint. Large structured panels (the Settings sidebar)
		 * keep their opaque product tone without duplicating the Flat or Glass
		 * recipe; it is ignored in Glass mode.
		 */
		flatClassName?: string;
		/**
		 * Gate the live backdrop on the shared visibility observer. Used by tall
		 * surfaces that can leave the viewport; small controls keep their blur.
		 */
		observeBackdrop?: boolean;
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
	// The launcher tile pane carries the icon's own squircle (the icon radius
	// plus the pane padding), so it starts from the surface role and the
	// product CSS refines the radius.
	tile: "surface",
};

/**
 * The single material entry point for product chrome — `KtabGlassSurface`.
 *
 * Components request a semantic ROLE (hero / toolbar / surface / search /
 * menu / tooltip / nested); the role → moerat material mapping stays
 * centralized here. Individual product components must NOT contain raw
 * Glass recipes.
 *
 *   - Liquid Glass → ONE LiquidGlass adapter node registered with the
 *     moerat scene (product/glass-scene.tsx): hero/toolbar pay the clear
 *     refractive material; every other role is the calm frosted material
 *     (the tile role is the exception — repeated tiles keep registering
 *     nothing and ride the CSS liquid-tile recipe behind the viewport
 *     gate, because dozens of live WebGL surfaces would tax the pager).
 *   - Flat → the flat shadcn surface from semantic tokens. Zero Glass.
 *
 * All transparency lives inside the library styles — never hardcode
 * bg-white/x here.
 */
export function GlassSurface({
	className,
	children,
	variant = "hero",
	shape,
	shadowless = false,
	flatClassName,
	observeBackdrop = false,
	appearanceOverride,
	style,
	isLiquid: hostIsLiquid = false,
	resolvedDark = false,
	prefersContrastMore = false,
	cornerScale = "soft",
	glassParams: hostGlassParams,
	...props
}: KtabGlassSurfaceProps) {
	const isLiquid = appearanceOverride
		? appearanceOverride === "glass"
		: hostIsLiquid;
	const glassParams = hostGlassParams ?? glassIntensityParams(60, resolvedDark);
	const rootRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!observeBackdrop) return;
		const element = rootRef.current;
		if (!element) return;
		return observeBackdropVisibility(element, (visible) => {
			element.dataset.glassBackdrop = visible ? "active" : "idle";
		});
	}, [observeBackdrop]);
	// prefers-contrast: more upgrades broad `surface` panels to the dense
	// `menu` tier so text survives any wallpaper. Hero keeps its lens.
	const effectiveVariant: GlassTier =
		prefersContrastMore && variant === "surface" ? "menu" : variant;
	const glassVariant = glassTierVariant(effectiveVariant);
	const resolvedShape = shape ?? ROLE_SHAPE[variant];
	// Refractive tiers own no veil in the variant map (liquid-refract is the
	// bare lens), so the role veil lands here: toolbar gets its isolated
	// milky/smoked recipe, hero its clearer sibling. Non-lens tiers already
	// carry their themed veils in the variant classes — never stack this.
	const lensVeil =
		effectiveVariant === "toolbar" || effectiveVariant === "hero"
			? glassLensVeil(effectiveVariant, resolvedDark)
			: "";
	const surfaceClassName = cn(
		"flex items-center",
		resolvedShape === "none" ? "rounded-none" : glassShape(resolvedShape),
		(variant === "hero" || variant === "toolbar") && "shadow-none",
		className,
	);

	if (isLiquid) {
		if (variant === "tile")
			return (
				<ViewportGlassTile
					{...props}
					data-glass-role={variant}
					data-glass-tone={resolvedDark ? "dark" : "light"}
					className={cn(
						"relative overflow-hidden text-[var(--ktab-glass-foreground-primary)]",
						surfaceClassName,
						glassVariantStyles[glassVariant],
					)}
					style={style}
				>
					{children}
				</ViewportGlassTile>
			);
		const refract = glassVariant === "liquid-refract";
		const denseTier =
			glassVariant === "liquid-menu" || glassVariant === "liquid-sidebar";
		const optics = glassLiquidProps(glassParams, denseTier ? "dense" : "clear");
		// Panels that float above content (the expanded search results, menus,
		// tooltips) take the lib's floating panel look; wallpaper-anchored
		// chrome (toolbar, hero, sidebar, widgets) stays flush.
		const floating =
			effectiveVariant === "search" ||
			effectiveVariant === "menu" ||
			effectiveVariant === "tooltip";
		return (
			<LiquidGlass
				{...props}
				ref={rootRef}
				floating={floating}
				blur={
					glassVariant === "liquid-sidebar"
						? MAX_LIQUID_GLASS_BLUR
						: optics.blur
				}
				refract={refract}
				tint={refract ? glassClearTint(glassParams, resolvedDark) : undefined}
				refraction={optics.refraction}
				saturation={optics.saturation}
				brightness={optics.brightness}
				bezel={optics.bezel}
				shape={resolvedShape}
				geometryKey={cornerScale}
				data-glass-role={variant}
				data-glass-tone={resolvedDark ? "dark" : "light"}
				className={cn(
					surfaceClassName,
					lensVeil,
					glassVariantStyles[glassVariant],
				)}
				style={style as CSSProperties}
			>
				{children}
			</LiquidGlass>
		);
	}

	return (
		<div
			{...props}
			ref={rootRef}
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

/** Repeated tiles use the CSS material's own border/highlight, not another
 * masked LiquidGlass rim. Keep all item DOM for DnD/layout, but only allocate
 * live backdrop passes near the viewport (including one row of overscan). */
function ViewportGlassTile({
	children,
	style,
	...props
}: HTMLAttributes<HTMLDivElement>) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		return observeBackdropVisibility(element, (visible) => {
			element.dataset.glassBackdrop = visible ? "active" : "idle";
		});
	}, []);
	return (
		<div {...props} ref={ref} data-glass-backdrop="idle" style={style}>
			{children}
		</div>
	);
}

/**
 * Canonical product name for the shared material primitive. `GlassSurface`
 * remains as the historical alias; new code should read `KtabGlassSurface`
 * as the `KtabTheme → tokens → roles → primitives → components` layer.
 */
export const KtabGlassSurface = GlassSurface;
