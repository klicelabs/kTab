import { defineConfig } from "@playwright/test";

/**
 * End-to-end suite for the built Chrome MV3 extension.
 *
 * It runs against `.output/chrome-mv3` (never the dev output) and drives the
 * real product in a persistent Chromium profile, so a run needs a build first:
 *
 *   bun run build && bun run e2e
 *
 * The browser itself is launched by `scripts/bench-lib.mjs`, not by the runner:
 * extensions need `launchPersistentContext` plus the load flags, and the
 * harness already owns that. A single worker keeps two profiles from fighting
 * over the same display and file handles on a developer machine.
 */
export default defineConfig({
	testDir: "./scripts/e2e",
	// `*.e2e.ts`, not `*.spec.ts`: the product suite runs `bun test scripts/`,
	// which would otherwise collect these files and fail on Playwright
	// globals leaking into the Bun runner.
	testMatch: "**/*.e2e.ts",
	fullyParallel: false,
	workers: 1,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	// A launch plus a real boot of the dashboard takes a few seconds; the
	// product's own motion and capture work needs headroom beyond that.
	timeout: 60_000,
	expect: { timeout: 10_000 },
	reporter: process.env.CI
		? [["list"], ["html", { open: "never" }]]
		: [["list"]],
	projects: [
		{
			// Chromium only: the extension is loaded through Chromium's
			// --load-extension flag. Firefox needs the signed/temporary add-on
			// flow (web-ext), which is a separate harness.
			name: "chromium",
		},
	],
});
