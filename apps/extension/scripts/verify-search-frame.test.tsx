import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
	SEARCH_EXIT_MS,
	SEARCH_TRANSITION_MS,
} from "../src/components/newtab/search/use-search-presence";
import { SettingsMotionFrame } from "../src/components/newtab/settings/settings-motion-workspace";
import { SEARCH_WIDTH_EXPANDED, SEARCH_WIDTH_MIN } from "../src/lib/constants";

const tokens = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const unifiedSearch = readFileSync(
	new URL(
		"../src/components/newtab/search/unified-search.tsx",
		import.meta.url,
	),
	"utf8",
).replace(/\r\n/g, "\n");
const presenceSource = readFileSync(
	new URL(
		"../src/components/newtab/search/use-search-presence.ts",
		import.meta.url,
	),
	"utf8",
).replace(/\r\n/g, "\n");
const packageJson = readFileSync(
	new URL("../package.json", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const readApp = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);
const constants = readApp("../src/lib/constants.ts");
const pathTypes = readApp("../src/types.ts");
const storage = readApp("../src/lib/storage.ts");
const appearancePane = readApp(
	"../src/components/newtab/settings/panes/appearance-pane.tsx",
);

function block(marker: string): string {
	const start = tokens.indexOf(marker);
	if (start < 0) return "";
	return tokens.slice(start, tokens.indexOf("}", start) + 1);
}

function layer(name: string): number {
	return Number(tokens.match(new RegExp(`--${name}:\\s*(\\d+)`))?.[1]);
}

test("Search keeps the page geometry: no inset, no frame radius change", () => {
	// The old recession eased the whole Home frame into a centered moldura.
	// That box change read as a zoom-out, so Search no longer touches the
	// frame at all — only the content wrapper blurs.
	expect(tokens).not.toContain(
		"html[data-search-receding] [data-speed-dial-inset]",
	);
	expect(tokens).not.toContain(
		"html[data-search-receding] [data-speed-dial-frame]",
	);
	expect(tokens).not.toContain("--search-frame-inset");
	expect(tokens).not.toContain("--search-frame-background");
	expect(tokens).not.toContain("--search-frame-glow-layer");
	expect(tokens).not.toContain(
		"transition: padding var(--search-frame-duration)",
	);
	expect(tokens).not.toContain(
		"transition: border-radius var(--search-frame-duration)",
	);
});

test("the recession is an opacity veil over a constant backdrop blur", () => {
	const veil = block(".ktab-search-recede-veil {");
	// The veil carries ONE constant backdrop-filter; only its opacity animates.
	// An animated `filter: blur()` on the frame re-convolved a full-viewport
	// layer every frame and hitched the search opening.
	expect(veil).toMatch(
		/backdrop-filter: blur\(var\(--search-frame-blur\)\)\s*brightness\(var\(--search-frame-brightness\)\)/,
	);
	expect(veil).toContain("pointer-events: none");
	expect(veil).toMatch(/transition: opacity var\(--search-frame-duration\)/);
	// The cached blur renders once, so the radius stays under 20px and the
	// clock matches the panel's 160ms instead of outliving it.
	expect(
		Number(tokens.match(/--search-frame-blur:\s*(\d+)px/)?.[1]),
	).toBeLessThan(20);
	expect(tokens).toContain("--search-frame-duration: 160ms");
	// The frame below carries no animated filter of its own anymore.
	const baseWrapper = block(".ktab-search-frame-content {");
	expect(baseWrapper).not.toContain("filter");
	expect(baseWrapper).not.toContain("will-change");
	expect(tokens).not.toContain(
		"html[data-search-receding] .ktab-search-frame-content",
	);
	expect(tokens).toContain("--search-frame-brightness: 0.92");
	expect(tokens).toContain("--search-frame-brightness: 0.88");
	expect(tokens).not.toContain("html::after");
	expect(layer("speed-dial-layer-search")).toBeGreaterThan(
		layer("speed-dial-layer-popover"),
	);
	expect(unifiedSearch).toContain('root.dataset.searchReceding = ""');
	expect(unifiedSearch).toContain("delete root.dataset.searchReceding");
	expect(unifiedSearch).toContain("document.body");
});

test("the frame wrapper owns the wallpaper and every child layer", () => {
	const motionWorkspace = readFileSync(
		new URL(
			"../src/components/newtab/settings/settings-motion-workspace.tsx",
			import.meta.url,
		),
		"utf8",
	).replace(/\r\n/g, "\n");
	const markup = renderToStaticMarkup(
		createElement(SettingsMotionFrame, {
			"data-speed-dial-frame": "true",
			// biome-ignore lint/correctness/noChildrenProp: required children prop in this non-JSX test.
			children: createElement("div", { id: "probe" }),
		}),
	);
	const { document } = parseHTML(markup);
	const wrapper = document.querySelector("[data-search-frame-content]");
	expect(motionWorkspace).toContain('className="ktab-search-frame-content"');
	expect(wrapper).not.toBeNull();
	expect(wrapper?.parentElement?.getAttribute("data-speed-dial-frame")).toBe(
		"true",
	);
	expect(wrapper?.querySelector("#bg-layer")).not.toBeNull();
	expect(wrapper?.querySelector("#probe")).not.toBeNull();
	// The veil sits beside the frame content, covering it without touching it.
	expect(
		wrapper?.parentElement?.querySelector(".ktab-search-recede-veil"),
	).not.toBeNull();
});

test("BorderBeam wraps the expanded search field through the package API", () => {
	expect(packageJson).toContain('"border-beam"');
	expect(unifiedSearch).toContain('import { BorderBeam } from "border-beam"');
	expect(unifiedSearch).toContain("<BorderBeam");
	for (const prop of [
		'size="md"',
		'colorVariant="colorful"',
		"strength={resolvedDark ? 1 : 1.25}",
		"brightness={resolvedDark ? 1.6 : 1.75}",
		'theme={resolvedDark ? "dark" : "light"}',
		"active={beamActive}",
		'"ktab-search-beam"',
		'ktabShape("searchCollapsed")',
	]) {
		expect(unifiedSearch).toContain(prop);
	}
	// Round 3: the beam is OPTIONAL (Appearance → Border beam, default off).
	// Round 4: the beamless branch must STILL render the `.ktab-search-beam`
	// morph wrapper — it carries the width transition/@starting-style seed
	// that unfolds the field from the launcher width. Turning the beam off
	// only drops the light layers, never the motion.
	expect(unifiedSearch).toContain("borderBeamEnabled");
	expect(unifiedSearch).toContain("search.borderBeam");
	expect(unifiedSearch).toContain("borderBeamEnabled ? (");
	expect(unifiedSearch).not.toContain("!borderBeamEnabled ? (");
	expect(unifiedSearch).toMatch(
		/<BorderBeam[\s\S]*?\{node\}[\s\S]*?<\/BorderBeam>/,
	);
	expect(unifiedSearch).toMatch(
		/<div\s+className=\{cn\(\s*"ktab-search-beam",\s*ktabShape\("searchCollapsed"\),?\s*\)\}\s*>\s*\{node\}\s*<\/div>/,
	);
	// Default off in the product contract, with an Appearance toggle row.
	expect(constants).toContain("borderBeam: false");
	expect(pathTypes).toContain("borderBeam: boolean");
	expect(storage).toContain("borderBeam");
	expect(appearancePane).toContain('label="Border beam"');
	expect(appearancePane).toContain("searchBorderBeam");
	// The package clips with a circular `inset(… round R)` and paints its ring
	// layers with their own circular radius; the field is a squircle. The
	// instance hands the clip to the wrapper (same radius, corner-shape
	// squircle), drops the package's circular clip-path, and makes the ring
	// layers inherit the wrapper's geometry so the inner ring never reads as a
	// second, fully rounded input.
	// `!important` is load-bearing: the package's own active-state rules
	// outrank a plain override, and its `inset(0 round R)` corner is circular,
	// which drew a rounder second outline beside the squircle field.
	expect(unifiedSearch).toContain(
		"clip-path: none !important; border-radius: inherit !important; corner-shape: inherit;",
	);
	expect(tokens).toMatch(
		/\.ktab-search-beam \{\s*width: 100%;\s*overflow: hidden;\s*corner-shape: squircle;/,
	);
	// The beam runs a rAF loop that rewrites a CSS variable, so it starts only
	// after the 160ms morph lands — never during the entrance.
	expect(unifiedSearch).toContain("() => setBeamReady(true)");
	expect(unifiedSearch).toContain("SEARCH_TRANSITION_MS,");
	// Reduced motion turns the beam off instead of leaving it orbiting.
	expect(unifiedSearch).toContain("useReducedMotion");
});

test("the results panel settles on the shared panel spring and folds back on exit", () => {
	expect(unifiedSearch).toContain("ktab-search-results-reveal");
	// Entrance: the glass settles 6px up on the shared panel spring.
	expect(unifiedSearch).toContain("open: { y: 0 },");
	expect(unifiedSearch).toContain("closed: { y: -6 },");
	// One clock for both directions: the wrapper no longer settles on a spring
	// while the exit tweens, which is what made opening feel quicker.
	expect(unifiedSearch).not.toContain("SPRING.panel");
	expect(unifiedSearch).toContain(
		"{ duration: DURATION.control, ease: EASE.out }",
	);
	// Exit: a WAAPI clip that tucks the sheet into the field bottom-to-top and is
	// removed when it lands. A RESTING clip-path (or opacity) on this chain is a
	// backdrop root per filter-effects-2 and would blind the panel's glass blur —
	// which is exactly what broke when the mask lived in the variants.
	expect(unifiedSearch).toContain(
		'const FOLD_REVEALED = "inset(-58px -58px -58px -58px round 0px)"',
	);
	expect(unifiedSearch).toContain(
		'const FOLD_TUCKED = "inset(-58px -58px 100% -58px round 0px)"',
	);
	expect(unifiedSearch).toContain("node.style.clipPath = FOLD_TUCKED");
	// The fold is exit-only ON PURPOSE: a clip installed during the entrance made
	// the panel a backdrop root for a moment, and its glass only picked the blur
	// up ~1s later. Opening stays mask-free.
	expect(unifiedSearch).toContain("if (open || reduceMotion) {");
	expect(unifiedSearch).not.toContain("const from = open ? FOLD_TUCKED");
	const reveal = block(".ktab-search-results-reveal");
	expect(reveal).not.toContain("opacity");
	// The CSS surface itself must never scale or transition on its own.
	const panel = block(".ktab-search-results-panel {");
	expect(panel).not.toContain("scale(");
	expect(panel).not.toContain("transition");
	expect(tokens).not.toContain(
		"@starting-style {\n\t.ktab-search-results-panel",
	);
	expect(tokens).not.toContain(
		'[data-search-state="closing"] .ktab-search-results-panel',
	);
	// The field content still crossfades in place; the surface never scales.
	expect(tokens).toMatch(
		/@starting-style \{\s*\.ktab-search-input-row \{\s*opacity: 0;\s*transform: translate3d\(0, 3px, 0\);/s,
	);
	expect(tokens).toMatch(
		/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.ktab-search-input-row[\s\S]*?transition: none;/,
	);
});

test("the results list keeps its lateral inset from the panel edge", () => {
	const list = block(".ktab-search-results-list {");
	// Row highlights used to span the panel edge to edge: the shared pill is
	// wider than its row by the inset, so the list has to be wider than that
	// inset on both sides.
	expect(list).toMatch(/padding: 6px 12px 10px;/);
	const inset = Number(
		unifiedSearch.match(/inset=\{(\d+)\}/)?.[1] ?? Number.NaN,
	);
	expect(inset).toBe(6);
});

test("the beam wrapper carries the field's own corner role", () => {
	// The ring layers `border-radius: inherit` from this wrapper. Without a
	// radius the cut is a rectangle: the beam squared off at the sides and the
	// round field cut it short at the corners in Soft and Discreet.
	expect(unifiedSearch).toMatch(
		/className=\{cn\(\s*"ktab-search-beam",\s*ktabShape\("searchCollapsed"\),\s*\)\}/,
	);
	// Line-anchored: the Rounded tier also has a `.ktab-search-beam` rule.
	const beam = block("\n.ktab-search-beam {");
	expect(beam).toContain("overflow: hidden");
	// No radius of its own: it is the shape role in the host that supplies it.
	expect(beam).not.toContain("border-radius");
	expect(beam).toContain("margin-inline: auto");
});

test("the expanded field grows out of the resting bar", () => {
	// beUI morphing search: the field (beam included) unfolds from the bar's
	// resting width into a wider surface. The resting bar keeps its own 420px
	// and stays responsive through the anchor's min(width, 100%) clamp.
	expect(unifiedSearch).toContain("--search-seed-width");
	expect(unifiedSearch).toContain("seedWidthRef.current =");
	expect(unifiedSearch).toContain("SEARCH_WIDTH_EXPANDED");
	expect(unifiedSearch).toContain(
		'"--speed-dial-search-width": `${SEARCH_WIDTH_MIN}px`',
	);
	expect(SEARCH_WIDTH_EXPANDED).toBeGreaterThan(SEARCH_WIDTH_MIN);
	// Line-anchored: the Rounded tier also has a `.ktab-search-beam` rule.
	const beam = block("\n.ktab-search-beam {");
	expect(beam).toContain(
		"transition: width var(--search-motion-duration) var(--ease-out);",
	);
	expect(tokens).toMatch(
		/@starting-style \{\s*\.ktab-search-beam \{\s*width: var\(--search-seed-width, 100%\);/,
	);
	// Reduced motion keeps the state change and drops the travel.
	expect(tokens).toMatch(
		/@media \(prefers-reduced-motion: reduce\) \{\s*\.ktab-search-beam,/,
	);
});

test("the field ends in one send action and no keycap phrases", () => {
	// Round 3: composer-reference send button — circular filled accent with a
	// plain up arrow (both the collapsed launcher and the expanded row).
	expect(unifiedSearch).toContain('name="arrow-up"');
	expect(unifiedSearch).not.toContain('name="send"');
	expect(unifiedSearch).toContain('className="ktab-search-send"');
	expect(unifiedSearch).toContain("send={");
	// The Tab target phrase and the Esc keycap are gone; the close control is
	// the same icon button as clear, and the action is the up arrow.
	expect(unifiedSearch).not.toContain("ktab-search-tab-hint");
	expect(unifiedSearch).not.toContain("ktab-search-template-hint");
	expect(unifiedSearch).not.toContain("<kbd>Esc</kbd>");
	expect(unifiedSearch).not.toContain("Find your next destination");
	expect(unifiedSearch).not.toContain("ktab-search-go");
	// The count stays announced even though the footer is gone.
	expect(unifiedSearch).toContain('role="status" aria-live="polite"');
	expect(unifiedSearch).toContain("sr-only");
	expect(tokens).not.toContain(".ktab-search-tab-hint");
	expect(tokens).not.toContain(".ktab-search-footer");
	expect(tokens).not.toContain(".ktab-search-go");
	const send = block(".ktab-search-send {");
	// Filled accent circle matching the lib composer send button.
	expect(send).toContain("border-radius: 999px");
	expect(send).toContain("background: var(--ktab-accent)");
	expect(tokens).toContain(".ktab-search-send:disabled");
});

test("the close finishes before the overlay unmounts", () => {
	// The field shrinks back to the launcher width on close: the mirror of its
	// @starting-style seed, so the whole search retracts into the bar it came
	// out of instead of vanishing at full width.
	expect(tokens).toMatch(
		/\.ktab-search-overlay\[data-search-state="closing"\] \.ktab-search-beam \{\s*width: var\(--search-seed-width, 100%\);/s,
	);
	// The panel's exit spring runs ~200ms. The presence timer has to outlast it
	// or the fold is cut mid-flight, which is what made the collapse read dry.
	expect(SEARCH_EXIT_MS).toBeGreaterThan(SEARCH_TRANSITION_MS);
	expect(SEARCH_EXIT_MS).toBeGreaterThanOrEqual(220);
	expect(presenceSource).toContain("SEARCH_EXIT_MS,");
});

test("reduced motion folds instantly instead of animating", () => {
	expect(presenceSource).toContain("immediate || reduceMotion");
	// No clip is installed at all when motion is reduced, and never on the way in.
	expect(unifiedSearch).toContain("if (open || reduceMotion) {");
});
