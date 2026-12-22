import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import type { Result } from "axe-core";
import { expect, settleUi } from "./extension";

/**
 * Accessibility gate for the Playwright suite.
 *
 * Every scan runs the full WCAG 2.0/2.1 A+AA rule set (layout and contrast
 * included — this layer has a real browser). A surface is green only when it
 * has zero violations outside the allowlist below.
 *
 * Allowlist policy (card rule 5): an entry suppresses ONE rule on ONE target
 * shape and must carry the reason plus a link (issue/PR/card). Blanket rule
 * disables are not allowed here — fix the violation, or justify the entry.
 * The list is intentionally empty today: every violation the first scans
 * surfaced was a real bug and got fixed in product code (see the PR body).
 */
export interface KnownViolation {
	/** Axe rule id, e.g. "color-contrast". */
	ruleId: string;
	/** Substring matched against the violation node's CSS target(s). */
	targetIncludes: string;
	/** Why this instance is accepted. */
	reason: string;
	/** Tracking link (Notion card, issue or PR). */
	link: string;
}

export const KNOWN_VIOLATIONS: KnownViolation[] = [];

function isAllowlisted(violation: Result): boolean {
	return violation.nodes.some((node) =>
		KNOWN_VIOLATIONS.some(
			(known) =>
				known.ruleId === violation.id &&
				node.target.some((target) => target.includes(known.targetIncludes)),
		),
	);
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
	let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]);
	if (include) builder = builder.include(include);
	const results = await builder.analyze();
	const unexpected = results.violations.filter(
		(violation) => !isAllowlisted(violation),
	);
	expect(
		unexpected,
		`axe violations on ${label}:\n${formatViolations(unexpected)}`,
	).toEqual([]);
}
