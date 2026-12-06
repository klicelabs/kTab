/**
 * Hover effect for the Home's tiles — bookmark cards, folders, app icons and
 * Quick Links, which all answer hover the same way.
 *
 * Two answers, or none:
 *   - `selection` is the shared Home hover frame (the product default);
 *   - `zoom` lifts the tile itself, whole: silhouette, shadow and footer.
 *
 * The choice is one attribute on <html> (`data-hover-effect`), so CSS owns the
 * look and a change applies live to every surface at once — no component
 * needs to know which effects are available.
 */
export type HoverEffect = "none" | "zoom" | "selection";

export const HOVER_EFFECTS: readonly {
	value: HoverEffect;
	label: string;
}[] = [
	{ value: "none", label: "None" },
	{ value: "zoom", label: "Zoom" },
	{ value: "selection", label: "Selection" },
];

const HOVER_EFFECT_SET = new Set<string>(HOVER_EFFECTS.map((e) => e.value));

export function normalizeHoverEffect(value: unknown): HoverEffect {
	return typeof value === "string" && HOVER_EFFECT_SET.has(value)
		? (value as HoverEffect)
		: "selection";
}

/** What a choice actually switches on. */
export function hoverEffectParts(effect: HoverEffect): {
	selection: boolean;
	zoom: boolean;
} {
	return {
		selection: effect === "selection",
		zoom: effect === "zoom",
	};
}
