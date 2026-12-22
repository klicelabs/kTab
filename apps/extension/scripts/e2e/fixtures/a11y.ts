import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import type { Result } from "axe-core";
import { expect, settleUi } from "./extension";

/**
 * Accessibility gate for the Playwright suite.
 *
 * Every scan runs the full WCAG 2.0/2.1/2.2 A+AA rule set (layout and
 * contrast included — this layer has a real browser, and it is the only
 * layer that can gate the layout-bound rules such as `color-contrast` and
 * the WCAG 2.2 `target-size`). A surface is green only when it has zero
 * violations outside the allowlist below.
 *
 * Allowlist policy (card rule 5): an entry suppresses ONE rule on ONE target
 * shape and must carry the reason plus a link (issue/PR/card). Blanket rule
 * disables are not allowed here — fix the violation, or justify the entry.
 * Almost every violation the scans surfaced was a real bug and got fixed in
 * product code; the one entry below is a measured false positive (see its
 * reason).
 */
export interface KnownViolation {
	/** Axe rule id, e.g. "color-contrast". */
	ruleId: string;
	/** Substring matched against the violation node's CSS target(s). */
	targetIncludes?: string;
	/** Substring matched against the violation node's HTML (for targets
	 * whose CSS selector is a generated id with no stable shape). */
	htmlIncludes?: string;
	/** Why this instance is accepted. */
	reason: string;
	/** Tracking link (Notion card, issue or PR). */
	link: string;
}

export const KNOWN_VIOLATIONS: KnownViolation[] = [
	{
		ruleId: "target-size",
		htmlIncludes: 'aria-label="Select ',
		reason:
			"Card selection checkboxes render a 20px visual control but own a genuine 32px pressed area via the ::after padding box (packages/ui product.css `.selection-checkbox [role=checkbox]::after`), regression-probed by the selection suite. Axe measures the border box only, so it reports 20px; the WCAG 2.2 target-size intent (pointer target and neighbor spacing) is met in practice.",
		link: "https://www.notion.so/42e8f8127fd381c7bcfdf450e675acbf",
	},
];

function isAllowlistedNode(ruleId: string, node: Result["nodes"][number]): boolean {
	return KNOWN_VIOLATIONS.some(
		(known) =>
			known.ruleId === ruleId &&
			((known.targetIncludes !== undefined &&
				node.target.some((target) =>
					target.includes(known.targetIncludes as string),
				)) ||
				(known.htmlIncludes !== undefined &&
					node.html.includes(known.htmlIncludes))),
	);
}

/** Drop allowlisted nodes one by one; a rule still fails on any other node. */
function unexpectedViolations(violations: Result[]): Result[] {
	return violations
		.map((violation) => ({
			...violation,
			nodes: violation.nodes.filter(
				(node) => !isAllowlistedNode(violation.id, node),
			),
		}))
		.filter((violation) => violation.nodes.length > 0);
}

function formatViolations(violations: Result[]): string {
	return violations
		.map((violation) => {
			const nodes = violation.nodes
				.slice(0, 5)
				.map(
					(node) =>
						`  - ${node.target.join(" ")}\n    ${node.html.slice(0, 200)}\n    ${node.failureSummary?.replace(/\n/g, "\n    ") ?? ""}`,
				)
				.join("\n");
			return `${violation.id} (${violation.impact ?? "no-impact"}, ${violation.nodes.length} node(s)):\n${nodes}`;
		})
		.join("\n\n");
}

/**
 * Scan the settled page and fail on any violation that is not allowlisted.
 * `include` scopes the scan to a subtree (e.g. an open dialog) so page-level
 * chrome behind a modal does not leak into the surface under test.
 */
export async function scanA11y(
	page: Page,
	label: string,
	{ include }: { include?: string } = {},
): Promise<void> {
	await settleUi(page);
	let builder = new AxeBuilder({ page }).withTags([
		"wcag2a",
		"wcag2aa",
		"wcag21a",
		"wcag21aa",
		"wcag22aa",
	]);
	if (include) builder = builder.include(include);
	const results = await builder.analyze();
	const unexpected = unexpectedViolations(results.violations);
	expect(
		unexpected,
		`axe violations on ${label}:\n${formatViolations(unexpected)}`,
	).toEqual([]);
}
