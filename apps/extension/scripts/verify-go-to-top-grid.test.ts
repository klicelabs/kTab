/**
 * Go to Top grid targeting regression (mobile two-section home).
 *
 * The pager keeps neighbour slides mounted after the current one. Taking the
 * last `.dial-grid` in the scroller picked a neighbour (virtualized grids
 * measured 0px there), so the control stayed hidden after a real deep scroll.
 * The selection must stay inside the current slide.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { findGoToTopGrid } from "../src/lib/go-to-top";

const goToTopSource = readFileSync(
	new URL("../src/components/newtab/go-to-top.tsx", import.meta.url),
	"utf8",
);

function scrollerFrom(body: string) {
	const { document } = parseHTML(
		`<!doctype html><html><body><div data-speed-dial-scroll>${body}</div></body></html>`,
	);
	const scroller = document.querySelector("[data-speed-dial-scroll]");
	if (!scroller) throw new Error("scroller missing");
	return scroller;
}

test("the current slide's grid wins over pager neighbours", () => {
	const scroller = scrollerFrom(`
		<div data-folder-pager-track>
			<div aria-hidden="false">
				<div class="dial-grid" id="current"></div>
			</div>
			<div aria-hidden="true" data-folder-pager-neighbor="next">
				<div class="dial-grid" id="next"></div>
			</div>
			<div aria-hidden="true" data-folder-pager-neighbor="previous">
				<div class="dial-grid" id="previous"></div>
			</div>
		</div>`);
	// DOM order puts both neighbours last; the visible page is the current.
	expect(findGoToTopGrid(scroller)?.id).toBe("current");
});

test("a folder transition still tracks the entering grid", () => {
	const scroller = scrollerFrom(`
		<div data-folder-pager-track>
			<div aria-hidden="false">
				<div class="dial-grid" id="exiting"></div>
				<div class="dial-grid" id="entering"></div>
			</div>
			<div aria-hidden="true" data-folder-pager-neighbor="next">
				<div class="dial-grid" id="neighbour"></div>
			</div>
		</div>`);
	expect(findGoToTopGrid(scroller)?.id).toBe("entering");
});

test("only neighbour grids mounted leaves no target (never a stale one)", () => {
	const scroller = scrollerFrom(`
		<div data-folder-pager-track>
			<div aria-hidden="true" data-folder-pager-neighbor="next">
				<div class="dial-grid" id="next"></div>
			</div>
		</div>`);
	expect(findGoToTopGrid(scroller)).toBeNull();
});

test("the control resolves its grid through the shared selection", () => {
	expect(goToTopSource).toContain("findGoToTopGrid(scrollEl)");
	expect(goToTopSource).not.toContain("grids[grids.length - 1]");
});

test("going to top hides the control even when the jump skips the sentinel", () => {
	// An instant jump (reduced motion) crosses from deep to the hero in one
	// frame: the sentinel never intersects the viewport, so no IO entry
	// arrives and the button would linger at the top.
	expect(goToTopSource).toMatch(
		/const scrollToTop = useCallback\(\(\) => \{[\s\S]*?setVisibleIfChanged\(false\);[\s\S]*?scrollRef\.current\?\.scrollTo\(/,
	);
});
