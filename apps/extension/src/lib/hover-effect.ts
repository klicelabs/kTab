/**
 * Hover effect for the Home's tiles — bookmark cards, app icons and Quick
 * Links, which all answer hover the same way.
 *
 * The choice is one setting with combinable parts rather than a list of
 * bespoke modes: `selection` is the shared Home hover frame (the current
 * behaviour), `zoom` lifts the tile itself, and `light` washes a pointer-
 * following highlight over it. Everything is expressed as one attribute on
 * <html> (`data-hover-effect`), so CSS owns the whole look and a change
 * applies live to every surface at once — no component needs to know.
 */
export type HoverEffect =
	| "none"
	| "zoom"
	| "selection"
	| "light"
	| "zoom-light"
	| "selection-light";

export const HOVER_EFFECTS: readonly {
	value: HoverEffect;
	label: string;
}[] = [
	{ value: "none", label: "None" },
	{ value: "zoom", label: "Zoom" },
	{ value: "selection", label: "Selection" },
	{ value: "light", label: "Light" },
	{ value: "zoom-light", label: "Zoom and light" },
	{ value: "selection-light", label: "Selection and light" },
];

const HOVER_EFFECT_SET = new Set<string>(HOVER_EFFECTS.map((e) => e.value));

export function normalizeHoverEffect(value: unknown): HoverEffect {
	return typeof value === "string" && HOVER_EFFECT_SET.has(value)
		? (value as HoverEffect)
		: "selection";
}

/** What a choice actually switches on. `selection` is the shared hover frame. */
export function hoverEffectParts(effect: HoverEffect): {
	selection: boolean;
	zoom: boolean;
	light: boolean;
} {
	return {
		selection: effect === "selection" || effect === "selection-light",
		zoom: effect === "zoom" || effect === "zoom-light",
		light:
			effect === "light" ||
			effect === "zoom-light" ||
			effect === "selection-light",
	};
}
