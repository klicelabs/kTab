import {
	type BrowserContext,
	test as base,
	expect,
	type Page,
} from "@playwright/test";
// The browser launch belongs to the shared harness in scripts/bench-lib.mjs:
// headless Chromium with the built MV3 extension loaded and the occlusion
// flags that keep animations running while the window is covered. The e2e
// suite reuses it instead of keeping a second copy of those flags.
// @ts-expect-error — plain .mjs harness, typed by its JSDoc contract only.
import { launchExtension } from "../../bench-lib.mjs";

export interface Extension {
	context: BrowserContext;
	extensionId: string;
}

/** Ready signal that does not depend on timing: the dashboard chrome is up. */
export async function waitForDashboard(page: Page): Promise<void> {
	await page.getByRole("tablist", { name: "Folders" }).waitFor();
	await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
}

/**
 * Wait until the surface has finished reacting to the last action: finite
 * animations done, and no structural mutation for a few frames. A test that
 * types into a form or scans a pane mid-transition reads a half-mounted
 * surface — an input that is about to be remounted, or text still blended with
 * its own background. Per-frame transform writes are filtered out so a
 * continuously animated dashboard still settles.
 */
export async function settleUi(
	page: Page,
	{ timeoutMs = 5000, quietFrames = 3 } = {},
): Promise<void> {
	await page.evaluate(
		async ({ timeoutMs, quietFrames }) => {
			const deadline = performance.now() + timeoutMs;
			while (performance.now() < deadline) {
				const pending = document.getAnimations().filter((animation) => {
					const timing = animation.effect?.getComputedTiming();
					return (
						timing?.iterations !== Number.POSITIVE_INFINITY &&
						animation.playState === "running"
					);
				});
				if (pending.length === 0) break;
				await Promise.allSettled(
					pending.map((animation) => animation.finished),
				);
			}

			await new Promise((resolve) => {
				let quiet = 0;
				let frames = 0;
				const observer = new MutationObserver(() => {
					quiet = 0;
				});
				observer.observe(document, {
					subtree: true,
					childList: true,
					attributes: true,
					attributeFilter: ["class", "hidden", "inert", "data-state"],
				});
				const loop = () => {
					quiet += 1;
					frames += 1;
					if (quiet >= quietFrames || frames > 240) {
						observer.disconnect();
						resolve(null);
						return;
					}
					requestAnimationFrame(loop);
				};
				requestAnimationFrame(loop);
			});
			await document.fonts?.ready?.catch?.(() => undefined);
		},
		{ timeoutMs, quietFrames },
	);
}

/**
 * Seed storage, then boot the dashboard cold from it.
 *
 * The envelope is written from the popup page (an extension page that never
 * boots the dashboard), the per-tab session is cleared, and the newtab opens
 * as a fresh document with a clean history entry. Reloading the pre-seed
 * dashboard instead would carry that document's per-tab back-nav session and
 * history state into the seeded boot, where they can name folders the seed no
 * longer has.
 */
export async function seedSetup(page: Page, seed: unknown): Promise<void> {
	const extensionId = new URL(page.url()).host;
	await page.goto(`chrome-extension://${extensionId}/popup.html`);
	await page.evaluate(async (data) => {
		sessionStorage.clear();
		await chrome.storage.local.set({ "perch-setup": JSON.stringify(data) });
	}, seed);
	await page.goto(`chrome-extension://${extensionId}/newtab.html`);
	await waitForDashboard(page);
}

/**
 * Wait until the app's navigation init has stamped the boot history entry
 * (lib/back-nav-session) with the boot folder at depth 0. Until then the
 * hydration-time initializer is still pending, and folder pushes or Back
 * clicks race it; once the entry names the boot folder the stack is live.
 */
export async function waitForNavigationSettled(
	page: Page,
	bootFolderId: string,
): Promise<void> {
	await expect
		.poll(() =>
			page.evaluate(() => {
				const state = window.history.state as {
					ktabBackNav?: boolean;
					ktabDepth?: number;
					folderId?: string;
				} | null;
				return state?.ktabBackNav === true
					? `${state.folderId}:${state.ktabDepth}`
					: null;
			}),
		)
		.toBe(`${bootFolderId}:0`);
}

/** Open the dashboard, optionally seeding storage first (seed + cold boot). */
export async function openNewtab(
	extension: Extension,
	seed?: unknown,
): Promise<Page> {
	const page = await extension.context.newPage();
	await page.goto(`chrome-extension://${extension.extensionId}/newtab.html`);
	await waitForDashboard(page);
	if (seed) await seedSetup(page, seed);
	return page;
}

/** A deterministic http page the popup can bookmark (no network involved). */
export async function serveArticle(
	context: BrowserContext,
	{ title = "A quiet reading list" } = {},
): Promise<Page> {
	await context.route("https://example.test/**", (route) =>
		route.fulfill({
			status: 200,
			contentType: "text/html; charset=utf-8",
			body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1><p>Static article served by the e2e suite.</p></body></html>`,
		}),
	);
	const page = await context.newPage();
	await page.goto("https://example.test/reading-list");
	await page.bringToFront();
	return page;
}

/**
 * Open the real popup as a tab and point it at another tab, which is what the
 * popup does when the toolbar action opens it: it reads the active tab of the
 * current window. A Playwright page cannot be a popup window, so the popup
 * tab is loaded once, the article is brought back to the front, and the popup
 * reloads against it.
 */
export async function openPopup(
	extension: Extension,
	article: Page,
): Promise<Page> {
	const popup = await extension.context.newPage();
	await popup.goto(`chrome-extension://${extension.extensionId}/popup.html`);
	await article.bringToFront();
	await popup.reload();
	return popup;
}

interface ExtensionFixtures {
	extension: Extension;
	newtab: Page;
}

export const test = base.extend<ExtensionFixtures>({
	// One fresh profile per test: the extension reads storage at boot, so a
	// shared profile would leak setup between flows. Launching costs ~1s.
	// biome-ignore lint/correctness/noEmptyPattern: Playwright's fixture signature requires it.
	extension: async ({}, use, testInfo) => {
		const launched = await launchExtension({ headless: true });
		const extension: Extension = {
			context: launched.context,
			extensionId: launched.extensionId,
		};
		// A CI failure must be diagnosable from the artifact alone: the trace
		// replays the whole flow and screenshots ride along as attachments.
		if (process.env.CI) {
			await launched.context.tracing.start({
				screenshots: true,
				snapshots: true,
			});
		}

		await use(extension);

		const failed = testInfo.status !== testInfo.expectedStatus;
		if (process.env.CI) {
			const tracePath = failed ? testInfo.outputPath("trace.zip") : undefined;
			await launched.context.tracing
				.stop(tracePath ? { path: tracePath } : undefined)
				.catch(() => undefined);
		}
		if (failed) {
			for (const [index, page] of launched.context.pages().entries()) {
				const shot = await page.screenshot().catch(() => null);
				if (!shot) continue;
				await testInfo
					.attach(`page-${index}`, { body: shot, contentType: "image/png" })
					.catch(() => undefined);
			}
		}
		await launched.context.close();
	},
	newtab: async ({ extension }, use) => {
		const page = await openNewtab(extension);
		await use(page);
	},
});

export { expect };
