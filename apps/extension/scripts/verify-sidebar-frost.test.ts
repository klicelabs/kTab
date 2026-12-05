/**
 * Settings sidebar frost: the liquid rail's veil is dense enough to keep
 * rail text legible over the lightest and darkest wallpapers in both color
 * schemes, while staying translucent and keeping the 3% glass-intensity
 * span. The flat material is already an opaque face — same treatment.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const variants = readFileSync(
	new URL("../../../packages/ui/src/lib/glass-variants.ts", import.meta.url),
	"utf8",
);
const sidebar = readFileSync(
	new URL(
		"../src/components/newtab/settings/settings-sidebar.tsx",
		import.meta.url,
	),
	"utf8",
);

function srgbLuminance(r: number, g: number, b: number): number {
	const f = (v: number) => {
		const c = v / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a: number, b: number): number {
	const [hi, lo] = a > b ? [a, b] : [b, a];
	return (hi + 0.05) / (lo + 0.05);
}

/** Veil alpha for a theme at a given glass intensity, from the class list. */
function veilAlpha(theme: "light" | "dark", intensity: number): number {
	const block =
		theme === "light"
			? variants.match(
					/bg-\[color-mix\(in_srgb,white_calc\((\d+)%\+var\(--ktab-glass-intensity\)\*3%\),transparent\)\] dark:bg-\[color-mix\(in_srgb,black_calc\((\d+)%/,
				)
			: variants.match(
					/white_calc\((\d+)%\+var\(--ktab-glass-intensity\)\*3%\),transparent\)\] dark:bg-\[color-mix\(in_srgb,black_calc\((\d+)%\+var\(--ktab-glass-intensity\)\*3%\)/,
				);
	if (!block) throw new Error("sidebar veil classes missing");
	const base = Number(theme === "light" ? block[1] : block[2]);
	return (base + intensity * 3) / 100;
}

/** Composited rail luminance over a wallpaper behind the Settings dim. */
function railLuminance(
	theme: "light" | "dark",
	wallpaperLuminance: number,
	intensity = 0.6,
): number {
	const dim = theme === "light" ? 0.22 : 0.42;
	const behindBackdrop = wallpaperLuminance * (1 - dim);
	const alpha = veilAlpha(theme, intensity);
	const veilLum = theme === "light" ? 1 : 0;
	return alpha * veilLum + (1 - alpha) * behindBackdrop;
}

test("the liquid sidebar veil is dense and keeps the intensity span", () => {
	expect(variants).toMatch(
		/liquidSidebarStyles = \[\s*"backdrop-blur-\[12px\]/,
	);
	// The 3% span survives: intensity 0 vs 100 must move the veil.
	expect(veilAlpha("light", 0)).toBeLessThan(veilAlpha("light", 1));
	expect(veilAlpha("dark", 0)).toBeLessThan(veilAlpha("dark", 1));
	// …but never reaches an opaque panel.
	expect(veilAlpha("light", 1)).toBeLessThan(0.9);
	expect(veilAlpha("dark", 1)).toBeLessThan(0.85);
});

test("rail text stays legible over the extreme wallpapers", () => {
	// Lightest wallpaper behind the dimmed Settings backdrop (light theme).
	const brightWallpaper = srgbLuminance(240, 240, 240);
	// Darkest wallpaper behind the dimmed Settings backdrop.
	const darkWallpaper = srgbLuminance(12, 12, 14);

	// Dark scheme, white primary ink over the lightest wallpaper: the
	// binding case that drove this density.
	const darkRailBrightWall = railLuminance("dark", brightWallpaper);
	const whiteInk = srgbLuminance(255, 255, 255);
	expect(contrast(whiteInk, darkRailBrightWall)).toBeGreaterThanOrEqual(4.5);
	expect(veilAlpha("light", 0.6)).toBeCloseTo(0.858);
	expect(veilAlpha("dark", 0.6)).toBeCloseTo(0.798);

	// Dark scheme over the darkest wallpaper stays comfortably readable.
	expect(
		contrast(whiteInk, railLuminance("dark", darkWallpaper)),
	).toBeGreaterThanOrEqual(4.5);

	// Light scheme, near-black ink over both wallpapers.
	const darkInk = srgbLuminance(20, 20, 22);
	expect(
		contrast(darkInk, railLuminance("light", brightWallpaper)),
	).toBeGreaterThanOrEqual(4.5);
	expect(
		contrast(darkInk, railLuminance("light", darkWallpaper)),
	).toBeGreaterThanOrEqual(4.5);
});

test("the flat material gives the rail the same opaque treatment", () => {
	// Flat mode paints a solid face (no wallpaper shows through), so it
	// cannot be the translucent one.
	expect(sidebar).toMatch(/bg-\[#f2f2f5\] dark:bg-\[#28282a\]/);
});
