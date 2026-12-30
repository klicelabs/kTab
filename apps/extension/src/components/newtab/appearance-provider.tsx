import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { ACCENT_COLORS } from "../../lib/accent";
import { useSetupStore } from "../../stores/setup-store";
import type {
	AccentColor,
	AppearanceMode,
	ColorScheme,
	CornerScale,
	MaterialMode,
} from "../../types";

export interface AppearanceContextValue {
	mode: AppearanceMode;
	/** Product material concept: Glass chrome vs Flat chrome. */
	material: MaterialMode;
	/** Legacy alias for `material === "glass"` (mirrors appearanceMode). */
	isLiquid: boolean;
	colorScheme: ColorScheme;
	accentColor: AccentColor;
	resolvedDark: boolean;
	/** prefers-contrast: more — promotes broad surfaces to the frosted recipe. */
	prefersContrastMore: boolean;
	/** Corner-scale preference; geometry consumers re-measure on change. */
	cornerScale: CornerScale;
}

const AppearanceContext = createContext<AppearanceContextValue>({
	mode: "liquid",
	material: "glass",
	isLiquid: true,
	colorScheme: "auto",
	accentColor: "blue",
	resolvedDark: true,
	prefersContrastMore: false,
	cornerScale: "soft",
});

export function AppearanceProvider({
	children,
}: {
	children: React.ReactNode;
}) {
	const mode = useSetupStore((s) => s.settings.appearanceMode);
	const colorScheme = useSetupStore((s) => s.settings.colorScheme ?? "auto");
	const accentColor = useSetupStore((s) => s.settings.accentColor ?? "blue");
	const cornerScale = useSetupStore((s) => s.settings.cornerScale ?? "soft");
	const hoverEffect = useSetupStore(
		(s) => s.settings.hoverEffect ?? "selection",
	);

	const [systemDark, setSystemDark] = useState<boolean>(() => {
		if (typeof window === "undefined") return true;
		return window.matchMedia("(prefers-color-scheme: dark)").matches;
	});
	const [prefersContrastMore, setPrefersContrastMore] = useState<boolean>(
		() => {
			if (typeof window === "undefined") return false;
			return window.matchMedia("(prefers-contrast: more)").matches;
		},
	);

	useEffect(() => {
		if (typeof window === "undefined") return;
		const mql = window.matchMedia("(prefers-color-scheme: dark)");
		const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
		mql.addEventListener("change", handler);
		return () => mql.removeEventListener("change", handler);
	}, []);

	useEffect(() => {
		if (typeof window === "undefined") return;
		const mql = window.matchMedia("(prefers-contrast: more)");
		const handler = (e: MediaQueryListEvent) =>
			setPrefersContrastMore(e.matches);
		mql.addEventListener("change", handler);
		return () => mql.removeEventListener("change", handler);
	}, []);

	const resolvedDark =
		colorScheme === "dark" || (colorScheme === "auto" && systemDark);
	const accent = ACCENT_COLORS[accentColor] ?? ACCENT_COLORS.blue;
	const material: MaterialMode = mode === "liquid" ? "glass" : "flat";

	useEffect(() => {
		if (typeof document === "undefined") return;
		if (resolvedDark) {
			document.documentElement.classList.add("dark");
			document.documentElement.classList.remove("light");
		} else {
			document.documentElement.classList.add("light");
			document.documentElement.classList.remove("dark");
		}
	}, [resolvedDark]);

	useEffect(() => {
		if (typeof document === "undefined") return;
		const root = document.documentElement;
		const value = resolvedDark ? accent.dark : accent.light;
		root.style.setProperty("--ktab-accent", value);
		root.style.setProperty("--ktab-accent-foreground", accent.foreground);
		root.style.setProperty("--ktab-accent-rgb", accent.rgb);
		// Text selection follows the accent so highlighted query text, menu
		// typeahead and field selections read as one system.
		root.style.setProperty("--selection", value);
		root.style.setProperty("--selection-foreground", accent.foreground);
		// Existing semantic surfaces use this established alias. Keep it mapped
		// to the new single accent source while migrating no decorative colors.
		root.style.setProperty("--apple-blue", value);
	}, [accent, resolvedDark]);

	useEffect(() => {
		if (typeof document === "undefined") return;
		const root = document.documentElement;
		// Top-level material contract: Flat mode must contain zero Glass and
		// Glass mode no forgotten Flat chrome. Styles that need the mode
		// (e.g. the toolbar disabled-ink gate) read this attribute.
		root.dataset.ktabMaterial = material;
		// High-contrast users get the frosted recipe for broad surfaces
		// (GlassSurface upgrades `surface` to the menu variant).
		root.dataset.ktabContrast = prefersContrastMore ? "more" : "less";
		// The corner scale drives tokens.css' --shape-* variables, so every
		// semantic shape role re-renders instantly (live settings preview) and
		// registered lib surfaces re-read their radius from the same token.
		root.dataset.ktabCorner = cornerScale;
		// Hover effect for cards, icons and Quick Links: one attribute, so CSS
		// owns the look and a change lands on every surface at once.
		root.dataset.hoverEffect = hoverEffect;
	}, [hoverEffect, material, prefersContrastMore, cornerScale]);

	const value = useMemo(
		() => ({
			mode,
			material,
			isLiquid: mode === "liquid",
			colorScheme,
			accentColor,
			resolvedDark,
			prefersContrastMore,
			cornerScale,
		}),
		[
			mode,
			material,
			colorScheme,
			accentColor,
			resolvedDark,
			prefersContrastMore,
			cornerScale,
		],
	);

	return (
		<AppearanceContext.Provider value={value}>
			{children}
		</AppearanceContext.Provider>
	);
}

export function useAppearance(): AppearanceContextValue {
	return useContext(AppearanceContext);
}
