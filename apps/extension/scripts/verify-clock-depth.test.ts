/**
 * Layered depth clock contract.
 *
 * Over a photo wallpaper (custom image or Pexels) the hero time sits
 * between the wallpaper and two authored foreground ridges: gradient
 * clipped glyphs with a soft bottom fade, ridges crossing the lower edge.
 * Solid, gradient and no-wallpaper surfaces keep the flat readout exactly
 * as before. The treatment is static paint — no animation, no pointer or
 * scroll listeners — and drops out under prefers-reduced-transparency.
 * Existing clock settings and the useClock hook are untouched.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const source = readFileSync(
	new URL("../src/components/newtab/clock-widget.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

const css = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

// The clock-depth block sits right before the compact clock type sizes.
const depthStart = css.indexOf("Clock depth layers");
const depthEnd = css.indexOf("@media (max-width: 480px)", depthStart);
const depthCss = css.slice(depthStart, depthEnd);

test("layered depth is gated to photo wallpapers, flat otherwise", () => {
	expect(source).toContain('backgroundType === "image"');
	expect(source).toContain('backgroundType === "pexels"');
	expect(source).toContain(
		'data-clock-depth={layeredDepth ? "layered" : "flat"}',
	);
	// Solid/gradient/none never mount the foreground.
	expect(source).toContain("layeredDepth ? (");
});

test("foreground ridges paint after the time and stay out of a11y tree", () => {
	const timeAt = source.indexOf("{time}");
	const svgAt = source.indexOf("clock-depth-foreground");
	expect(timeAt).toBeGreaterThan(-1);
	expect(svgAt).toBeGreaterThan(timeAt);
	expect(source).toContain("clock-depth-ridge-far");
	expect(source).toContain("clock-depth-ridge-near");
	expect(source).toContain('aria-hidden="true"');
});

test("existing settings and hook drive the readout unchanged", () => {
	expect(source).toContain("useClock()");
	expect(source).toContain("(56 * (clockSize || 100)) / 100");
	expect(source).toContain("(20 * (dateSize || 100)) / 100");
	expect(source).toContain("HERO_TEXT_SHADOW");
});

test("gradient fill and bottom fade apply only in layered mode", () => {
	expect(depthCss).toContain('[data-clock-depth="layered"] .clock-time');
	expect(depthCss).toContain("background-clip: text");
	expect(depthCss).toContain("mask-image: linear-gradient(");
	expect(depthCss).toContain("drop-shadow(");
	// Flat mode keeps the solid wallpaper ink: no unscoped .clock-time rule.
	const unscoped = depthCss
		.split("\n")
		.filter((line) => /^\.clock-time\s*\{/.test(line));
	expect(unscoped).toEqual([]);
});

test("reduced transparency removes the scene treatment, motion stays none", () => {
	expect(depthCss).toContain("@media (prefers-reduced-transparency: reduce)");
	expect(depthCss).toContain(
		'[data-clock-depth="layered"] .clock-depth-foreground',
	);
	expect(depthCss).toContain("background-image: none");
	expect(depthCss).toContain("@media (prefers-reduced-motion: reduce)");
	expect(depthCss).not.toContain("@keyframes");
});

test("no per-frame work: no listeners, no animation loop in the widget", () => {
	expect(source).not.toContain("requestAnimationFrame");
	expect(source).not.toContain("addEventListener");
	expect(source).not.toContain("mousemove");
	expect(source).not.toContain("pointermove");
	// The only animation token in the depth block pins it OFF.
	const animations = depthCss
		.split("\n")
		.filter((line) => line.includes("animation:"));
	expect(animations).toEqual(["\t\tanimation: none;"]);
});
