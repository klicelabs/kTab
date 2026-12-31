/**
 * Flight frame-budget wiring: the flight keeps heavy work (neighbour
 * mounts, Search morph layout, icon parsing/decoding) off the takeoff,
 * flight and landing frames.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);

const pagerHook = read("../src/hooks/use-folder-pager.ts");
const iconResolver = read("../src/lib/icon-resolver.ts");
const interactionQuiet = read("../src/lib/interaction-quiet.ts");
const morph = read(
	"../../../packages/ui/src/components/motion/expandable-control.tsx",
);
const liquidGlass = read(
	"../../../packages/ui/src/components/liquid-glass.tsx",
);

test("folder pager warms neighbours off touchstart and on horizontal intent", () => {
	const downStart = pagerHook.indexOf("function onPointerDown");
	const downEnd = pagerHook.indexOf("function onPointerMove", downStart);
	const moveEnd = pagerHook.indexOf("function onPointerUp", downEnd);
	expect(downStart).toBeGreaterThan(-1);
	expect(downEnd).toBeGreaterThan(downStart);
	const down = pagerHook.slice(downStart, downEnd);
	const move = pagerHook.slice(downEnd, moveEnd);
	// Touchstart records the gesture only: no neighbour state update and no
	// clientWidth layout read (a vertical section flight must pay neither).
	expect(down).not.toContain("setPreloaded(true)");
	expect(down).not.toContain("setDeferSide");
	expect(down).not.toContain("clientWidth");
	// Horizontal lock measures width and warms the neighbours.
	expect(move).toContain(
		"gesture.width = track()?.clientWidth ?? scroller.clientWidth",
	);
	expect(move).toContain("preloadedRef.current = true;");
	expect(move).toContain("setPreloaded(true);");
	// The idle warm restarts on input so it can never land in a gesture.
	expect(pagerHook).toContain(
		'window.addEventListener("pointerdown", postpone',
	);
	expect(pagerHook).toContain('window.addEventListener("touchstart", postpone');
	expect(pagerHook).toContain('window.addEventListener("wheel", postpone');
});

test("search morph keeps the grid-track morph outside the section flight", () => {
	expect(morph).toContain('gridTemplateColumns: expanded ? "1fr" : "0fr"');
	// Restored beUI morph: the compact footprint travels on the grid track
	// with the same drawer ease as the icon; the section flight never toggles
	// the compact segment (the desktop handoff starts past the grid rest), so
	// this width tween stays off the takeoff/landing critical path.
	expect(morph).toContain(
		"grid-template-columns ${expanded ? ENTER_MS : EXIT_MS}ms var(--ease-drawer)",
	);
	expect(morph).toContain("transition: reduceMotion");
	expect(morph).not.toContain('transition: "none"');
	// Content arrives with the same beat — no staggered 40ms delay.
	expect(morph).not.toContain("40ms");
	expect(morph).toContain("transform: expanded");
	expect(morph).toContain("clipPath: expanded");
});

test("liquid glass renders through the moerat scene, no SVG lens on the morph path", () => {
	// The vendored glasscn engine rebuilt a PNG displacement map per size
	// and re-rasterized its SVG filter on the Landing frame when the Search
	// segment morphed. The moerat engine draws refraction in a WebGL2
	// worker off the main thread, so a morph never rebuilds anything here:
	// the adapter only registers the surface and keeps the CSS fallback.
	expect(liquidGlass).toContain("useKtabGlassRegistration");
	expect(liquidGlass).not.toContain("createDisplacementMap");
	expect(liquidGlass).not.toContain("feDisplacementMap");
	expect(liquidGlass).not.toContain("morphingWidthOnly");
	// Fallback ceiling stays inside the same blur budget off-scene.
	expect(liquidGlass).toContain("MAX_LIQUID_GLASS_BLUR");
});

test("icon resolution heavy continuations wait for interaction quiet", () => {
	// DOMParser and canvas decode are main-thread tasks: gate them behind
	// the quiet window instead of letting a fetch callback land mid-flight.
	expect(iconResolver).toContain(
		'import { waitForInteractionQuiet } from "./interaction-quiet";',
	);
	expect(iconResolver).toMatch(
		/await waitForInteractionQuiet\(\);\s*const doc = parseIntoDocument/,
	);
	expect(iconResolver).toMatch(
		/await waitForInteractionQuiet\(\);\s*const SIZE = 32;/,
	);
	expect(interactionQuiet).toContain('data-section-flying="true"');
	expect(interactionQuiet).toContain('"pointerdown"');
	expect(interactionQuiet).toContain('"touchstart"');
	expect(interactionQuiet).toContain('"wheel"');
	expect(interactionQuiet).toContain("waitForInteractionQuiet");
});
