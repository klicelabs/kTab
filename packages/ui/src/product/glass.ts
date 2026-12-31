import {
	glassVariantStyles,
	KTAB_GLASS_SURFACE_CLASS,
	type LiquidGlassDensity,
} from "@ktab/ui/lib/glass-variants";
import { type KtabShapeName, ktabShape } from "@ktab/ui/lib/shapes";
import type { FlatElevation } from "@ktab/ui/lib/surface";
import { flatSunken, flatSurface } from "@ktab/ui/lib/surface";
import { cn } from "../lib/utils";

export type GlassShape = KtabShapeName;

/**
 * Semantic Glass roles. Components request PURPOSE, never a raw lib prop —
 * the role → `@moerat/liquid-glass` variant mapping lives in
 * `glass-surface.tsx` / `liquid-glass.tsx`:
 *
 *   Round 3: EVERY liquid role uses the ONE lib regular material, untinted.
 *   Hero, toolbar, surface, search, menu, tooltip, sidebar, tile and nested
 *   differ only by geometry role (--shape-*), the floating panel look for
 *   search/menu/tooltip, and their CSS fallback class pre-live.
 */
export type GlassTier =
	| "hero"
	| "toolbar"
	| "surface"
	| "nested"
	| "search"
	| "menu"
	| "sidebar"
	| "tooltip"
	| "tile";

const GLASS_TIER_VARIANTS = {
	hero: "liquid-refract",
	toolbar: "liquid-refract",
	surface: "liquid",
	nested: "subtle",
	search: "liquid-menu",
	menu: "liquid-menu",
	sidebar: "liquid-sidebar",
	tooltip: "liquid-menu",
	tile: "liquid-tile",
} as const;

/** CSS-fallback recipe class for a semantic role (pre-live / no scene only). */
export function glassTierVariant(tier: GlassTier) {
	return GLASS_TIER_VARIANTS[tier];
}

/**
 * @deprecated Round 2's clear-material role wash. Round 3 unifies every
 * surface on the lib regular material with no tint; kept only so external
 * imports keep compiling (values remain in globals.css for fallback CSS).
 */
export type GlassClearRole = "toolbar" | "hero";

export function glassClearTint(role: GlassClearRole): string {
	return role === "toolbar"
		? "var(--ktab-glass-clear-toolbar-tint)"
		: "var(--ktab-glass-clear-hero-tint)";
}

/**
 * Shared kTab geometry. Pills keep native full rounding; every other shape
 * uses the incumbent squircle utility and its paired Firefox fallback token.
 * The radius classes are the single corner source: the moerat surface reads
 * its radius from the live element's computed border-radius, so the lib body
 * and the layout box always resolve the same --shape-* token.
 */
export function glassShape(shape: GlassShape): string {
	return cn(ktabShape(shape));
}

/**
 * Shared material entry point for class-only surfaces (menus, panels, trays).
 *
 * Liquid mode returns the registration marker plus the CSS fallback recipe.
 * The fallback paints before the scene registers the element and whenever no
 * scene exists; while live, `[data-ktab-glass-live]` (globals.css) switches
 * every legacy glass paint off so the lib canvas is the ONLY material.
 */
export function glassMaterial(
	isLiquid: boolean,
	elevation: Extract<
		FlatElevation,
		"floating" | "menu" | "panel" | "dialog"
	> = "floating",
	density: LiquidGlassDensity = "regular",
): string {
	if (!isLiquid) return flatSurface(elevation);
	return cn(
		density === "dense"
			? glassVariantStyles["liquid-menu"]
			: glassVariantStyles.liquid,
		KTAB_GLASS_SURFACE_CLASS,
	);
}

/** Shared foreground ladder for readable Glass content. */
export type GlassForegroundVariant =
	| "primary"
	| "secondary"
	| "muted"
	| "disabled";

const GLASS_FOREGROUND_CLASSES: Record<GlassForegroundVariant, string> = {
	primary: "text-[var(--ktab-glass-foreground-primary)]",
	secondary: "text-[var(--ktab-glass-foreground-secondary)]",
	muted: "text-[var(--ktab-glass-foreground-muted)]",
	disabled: "text-[var(--ktab-glass-foreground-disabled)]",
};

/**
 * Primary Glass content is opaque black in Light and opaque white in Dark.
 * Alpha is reserved for secondary, muted and disabled semantics.
 */
export function glassForeground(
	variant: GlassForegroundVariant = "primary",
): string {
	return GLASS_FOREGROUND_CLASSES[variant];
}

/**
 * Card-local CSS fallback recipe (card-shaped tiles register themselves as
 * lib surfaces — see `KtabFolderTile`; this class is their pre-live/no-scene
 * material and is neutralised once the surface is live).
 */
export function glassCardMaterial(isLiquid: boolean): string {
	return isLiquid ? glassVariantStyles.liquid : flatSurface("floating");
}

/**
 * Dropdown menu surface (overflow / search popovers).
 * Liquid: dense fallback recipe + registration marker + section shape.
 * Classic: standard opaque popover.
 */
export function glassDropdown(isLiquid: boolean, resolvedDark = true): string {
	void resolvedDark;
	return cn(
		glassMaterial(isLiquid, "menu", "dense"),
		glassShape("section"),
		"p-1.5",
		isLiquid ? glassForeground() : "text-popover-foreground",
	);
}

/**
 * Dropdown menu item.
 *
 * Liquid: neutral hover wash (a material response, never accent), accent
 * focus/highlight (keyboard selection IS the accent row, macOS-style).
 * Type is regular 13px — hierarchy comes from spacing and the accent row,
 * never from bold labels.
 * Classic: standard muted hover.
 *
 * `pillOwned` is for rows rendered inside a motion menu whose shared pill
 * already paints the background (accent on active, nothing otherwise): it
 * strips the native hover wash AND the native focus bg so exactly one
 * surface ever shows.
 *
 * No cursor override: kTab uses the platform arrow cursor for normal
 * clickable UI (menu rows included), matching native desktop menus.
 */
export function glassDropdownItem(
	isLiquid: boolean,
	resolvedDark = true,
	opts?: { pillOwned?: boolean },
): string {
	void resolvedDark;
	const shape = `${glassShape("menuControl")} px-3 py-2 text-[13px] font-normal transition-colors duration-100 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-40`;
	// Pill-owned rows: the motion pill is the single background (active rows
	// get the selection pill + its foreground from the menu primitive; the
	// foreground classes below still apply). Never stack a native wash under it.
	// Round 4: list rows use the clearly visible solid selection fill (the
	// contrast-safe decoupled selection blue shared with menu pills and
	// primary actions, so white row ink keeps 4.5:1 for every accent choice)
	// in Glass AND Flat, never a faint wash; hover and keyboard focus share it.
	const hoverPaint = opts?.pillOwned
		? ""
		: "hover:bg-[var(--ktab-nav-selection)] hover:text-[var(--ktab-nav-selection-foreground)]";
	const focusPaint = opts?.pillOwned
		? ""
		: "focus:bg-[var(--ktab-nav-selection)] focus:text-[var(--ktab-nav-selection-foreground)]";
	if (isLiquid) {
		return `${shape} ${glassForeground()} ${hoverPaint} ${focusPaint}`;
	}
	return `${shape} text-flat-ink ${hoverPaint} ${focusPaint}`;
}

/**
 * Pill variant of the dropdown item for toolbar-anchored menus (e.g. the
 * folder-overflow "search folders" menu). Same ink recipe as
 * glassDropdownItem, but a true capsule — never squircle.
 */
export function glassDropdownItemPill(
	isLiquid: boolean,
	resolvedDark = true,
): string {
	void resolvedDark;
	const shape =
		"rounded-full px-3 py-2 text-[13px] font-normal transition-colors duration-100 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-40";
	if (isLiquid) {
		return `${shape} ${glassForeground()} hover:bg-foreground/[0.08] hover:text-[var(--ktab-glass-foreground-primary)] focus:bg-[var(--ktab-nav-selection)] focus:text-[var(--ktab-nav-selection-foreground)]`;
	}
	return `${shape} text-flat-ink hover:bg-flat-sunken-raised focus:bg-[var(--ktab-nav-selection)] focus:text-[var(--ktab-nav-selection-foreground)]`;
}

/**
 * Menu inset kept at its original value: the panel's section radius minus the
 * `control` radius. The rows use the smaller `menuControl` role for their
 * radius and corner formula, but the inset stays at the established menu
 * padding (4 / 6 / 8px across Discreet / Soft / Rounded) — widening it to
 * match the row radius made the menus visibly roomier than the rest of the
 * app, which is not wanted.
 */
export function glassMenuInset(): string {
	return "p-[calc(var(--shape-section,22px)-var(--shape-control,16px))]";
}

/**
 * Menu surface shared by card, tab, page, and overflow context menus — one
 * recipe so every menu reads as the same layer. Liquid mode: dense fallback
 * recipe + registration marker; the lib draws the frosted floating panel.
 * Flat mode: the existing solid popover surface and elevation.
 */
export function glassMenu(isLiquid: boolean, resolvedDark = true): string {
	void resolvedDark;
	// `ktab-menu` opts the panel into the edge-item radius contract
	// (product.css): rows at the top/bottom of the menu follow the container's
	// radius minus its inset, mirroring the lib menu's --_lg-edge formula.
	const layout = cn(
		"ktab-menu min-w-44",
		glassMenuInset(),
		glassShape("section"),
	);

	if (isLiquid) {
		return cn(layout, glassMaterial(true, "menu", "dense"), glassForeground());
	}

	return cn(layout, glassMaterial(false, "menu"), "text-flat-ink");
}

/**
 * Quiet inset field for use INSIDE a menu surface (e.g. the overflow
 * dropdown's search/create input). The parent surface already provides the
 * material, so this only draws a hairline boundary directly on it: no second
 * filled panel, no raised inner card, no brightness jump - just a restrained
 * border that firms up on focus. Its radius is the menu's concentric edge
 * radius (container `--shape-section` minus the menu inset
 * `--shape-section - --shape-control` = `--shape-control`), so it tracks
 * Corner rounding live tier-for-tier with the surrounding menu.
 */
export function glassField(isLiquid: boolean): string {
	if (isLiquid) {
		return cn(
			glassShape("control"),
			"border border-black/[0.14] bg-transparent text-[var(--ktab-glass-foreground-primary)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-[var(--ktab-glass-foreground-secondary)] motion-reduce:transition-none dark:border-white/[0.16]",
			"focus:border-[var(--ktab-accent)] focus:ring-1 focus:ring-[var(--ktab-accent)]/30",
			"focus-within:border-[var(--ktab-accent)] focus-within:ring-1 focus-within:ring-[var(--ktab-accent)]/30",
			"has-[[data-slot=input-group-control]:focus-visible]:border-[var(--ktab-accent)] has-[[data-slot=input-group-control]:focus-visible]:ring-1 has-[[data-slot=input-group-control]:focus-visible]:ring-[var(--ktab-accent)]/30",
		);
	}
	return cn(
		glassShape("control"),
		flatSunken("controlPressed"),
		"text-flat-ink placeholder-flat-ink-muted outline-none transition-[box-shadow,color] duration-150 motion-reduce:transition-none",
		"focus-within:ring-1 focus-within:ring-ring/35 focus:ring-1 focus:ring-ring/35",
	);
}

/**
 * Pill variant of the quiet inset field for toolbar-anchored menus.
 */
export function glassFieldPill(isLiquid: boolean): string {
	if (isLiquid) {
		return cn(
			"rounded-full border border-black/[0.14] bg-transparent text-[var(--ktab-glass-foreground-primary)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-[var(--ktab-glass-foreground-secondary)] motion-reduce:transition-none dark:border-white/[0.16]",
			"focus:border-[var(--ktab-accent)] focus:ring-1 focus:ring-[var(--ktab-accent)]/30",
			"focus-within:border-[var(--ktab-accent)] focus-within:ring-1 focus-within:ring-[var(--ktab-accent)]/30",
			"has-[[data-slot=input-group-control]:focus-visible]:border-[var(--ktab-accent)] has-[[data-slot=input-group-control]:focus-visible]:ring-1 has-[[data-slot=input-group-control]:focus-visible]:ring-[var(--ktab-accent)]/30",
		);
	}
	return cn(
		"rounded-full",
		flatSunken("controlPressed"),
		"text-flat-ink placeholder-flat-ink-muted outline-none transition-[box-shadow,color] duration-150 motion-reduce:transition-none",
		"focus-within:ring-1 focus-within:ring-ring/35 focus:ring-1 focus:ring-ring/35",
	);
}

/**
 * Shared `card-footer` material role (legacy opt-in "glass" footer variant;
 * the shipped footer is the fade scrim). Liquid: dense fallback recipe +
 * registration marker + ink.
 */
export function glassCardFooter(isLiquid: boolean): string {
	if (isLiquid) {
		return cn(
			glassVariantStyles["liquid-menu"],
			KTAB_GLASS_SURFACE_CLASS,
			glassForeground(),
		);
	}
	return "bg-flat-sunken-raised text-flat-ink";
}

/**
 * Elegant keyboard-focus ring that stays legible on glass and flat alike.
 */
export function glassFocusRing(isLiquid: boolean): string {
	return cn(
		"focus-visible:outline-none focus-visible:ring-2",
		isLiquid
			? "focus-visible:ring-[var(--ktab-accent)]/80"
			: "focus-visible:ring-ring",
	);
}

/**
 * Drop-target emphasis. Live lib surfaces switch box-shadow off (the lib
 * draws the only rim/shadow), so the liquid branch uses an outline.
 */
export function glassDropRing(isLiquid: boolean): string {
	return isLiquid
		? "outline-2 -outline-offset-2 outline-[var(--ktab-accent)]/80"
		: "ring-2 ring-ring/80";
}

/**
 * Tooltip surface. Compact, dense, extremely readable: strong primary ink,
 * subtle secondary text, control squircle. Liquid mode: dense fallback recipe
 * + registration marker; the lib renders the floating panel.
 *
 * Settings tooltips intentionally stay Flat: they live inside the Flat
 * Settings body. This role is for wallpaper-anchored product tooltips.
 */
export function glassTooltip(isLiquid: boolean): string {
	if (isLiquid) {
		return cn(
			glassShape("control"),
			glassVariantStyles["liquid-menu"],
			KTAB_GLASS_SURFACE_CLASS,
			"inline-flex max-w-xs items-center gap-1.5 px-2.5 py-1 font-normal text-[12px] shadow-lg",
			glassForeground(),
		);
	}
	return cn(
		glassShape("control"),
		"inline-flex max-w-xs items-center gap-1.5 bg-foreground px-2.5 py-1 font-normal text-[12px] text-background shadow-lg",
	);
}

/**
 * Bonjourr-style clean shadow — guarantees legibility for hero text that sits
 * directly on the wallpaper (clock, empty state) on both bright and
 * busy, without a heavy scrim.
 */
export const HERO_TEXT_SHADOW =
	"0 1px 12px rgba(0,0,0,0.45), 0 1px 2px rgba(0,0,0,0.35)";

/**
 * Text color utility for material surfaces. Glass follows the theme ink scale:
 * black in Light and white in Dark. Direct wallpaper content uses
 * `wallpaperText` instead and keeps its own contrast treatment.
 */
export function glassText(
	isLiquid: boolean,
	variant: "primary" | "secondary" | "muted" = "primary",
	resolvedDark = true,
): string {
	void resolvedDark;
	if (isLiquid) {
		switch (variant) {
			case "primary":
				return glassForeground("primary");
			case "secondary":
				return glassForeground("secondary");
			case "muted":
				return glassForeground("muted");
		}
	}
	switch (variant) {
		case "primary":
			return "text-foreground";
		case "secondary":
			return "text-foreground/80";
		case "muted":
			return "text-muted-foreground";
	}
}

/**
 * Semantic ink for content painted directly over the wallpaper.
 */
export function wallpaperText(
	variant: "primary" | "secondary" | "muted" = "primary",
): string {
	switch (variant) {
		case "primary":
			return "wallpaper-overlay-text";
		case "secondary":
			return "wallpaper-overlay-text-secondary";
		case "muted":
			return "wallpaper-overlay-text-muted";
	}
}
