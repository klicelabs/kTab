# Test and bench tooling

- `verify-*.test.ts(x)` — the product test suite (`bun test --isolate scripts/`), unit and behavior level.
- `verify-*-e2e.mjs`, `bench-*.mjs` — diagnostic browser harnesses, **not** tests: see [Diagnostic bench tooling](#diagnostic-bench-tooling).
- `e2e/` — the Playwright end-to-end suite, see [End-to-end tests](#end-to-end-tests-playwright).

## End-to-end tests (Playwright)

The only suite that drives the real product in a real browser. It loads the built
Chrome MV3 extension from `.output/chrome-mv3` into a persistent Chromium profile
(`launchPersistentContext` with `--disable-extensions-except` / `--load-extension`)
and covers the flows a user meets first. A run therefore needs a build first:

```bash
cd apps/extension
bun run e2e:install   # once per machine: downloads the Chromium the runner uses
bun run build
bun run e2e           # headless; add --headed to watch, or --ui for the inspector
```

Layout:

- `playwright.config.ts` (in `apps/extension`) — one worker, one Chromium project, traces and screenshots kept on failure. Test files use the `*.e2e.ts` suffix so `bun test scripts/` never collects them.
- `e2e/fixtures/extension.ts` — launches the extension through `scripts/bench-lib.mjs` (the launch flags live there, not in a second copy), opens the dashboard, serves a deterministic article page, and drives the popup against it. Each test gets a fresh profile; `seedSetup` writes the storage seed from the popup page (clearing the per-tab session) and then opens newtab as a fresh document, so the product boots cold from storage without the pre-seed document's back-nav session or history entry.
- `e2e/*.e2e.ts` — one file per flow.
- `e2e/a11y.e2e.ts` + `e2e/fixtures/a11y.ts` — axe accessibility scans over the covered flows, see [Accessibility](#accessibility-axe-core).

Covered flows: first use (empty Home, first bookmark from the empty-state CTA),
adding a card (empty-state form and the popup, including the second save updating
instead of duplicating), reordering a card by drag-and-drop, creating a root
folder from the tab bar, opening a folder and coming back, switching root
folders, unified search (results, folder navigation, Escape), settings
(categories, a toggle that survives a reload), and importing bookmarks from a
Netscape HTML file.

## Accessibility (axe-core)

Two layers, both WCAG 2.0/2.1/2.2 A+AA via axe-core (`axe-core` + `@axe-core/playwright`):

- `verify-a11y.test.ts` (bun suite) — renders the page/folder context menus, the
  recent-actions dialog and the quick-link editor with the linkedom harness, then
  runs `axe.run` over the serialized markup reparsed into jsdom. Axe's traversal
  errors out under linkedom (every rule returns "incomplete"), which is why jsdom
  (pinned to 26 — newer jsdom breaks under Bun's undici) does the axe run while
  linkedom still does the rendering. Rules disabled **only here**:
  `color-contrast` and `target-size`, because both need layout and jsdom has
  none; the Playwright layer below gates them.
- `e2e/a11y.e2e.ts` (Playwright) — the full rule set, contrast included, over the
  real flows: fresh and seeded newtab home, folder view, every settings category
  (sidebar + pane), search overlay and results, the popup, page context menu,
  selection tray, folder-tab context menu, recent-actions dialog, and the
  quick-link editor dialog. Dialog scans scope to the dialog subtree.

Known violations live in `KNOWN_VIOLATIONS` (`e2e/fixtures/a11y.ts`): one rule on
one target shape per entry, always with a reason and a link — no blanket rule
disables. The list carries one justified entry (the card selection checkbox:
20px visual control with a genuine 32px pressed area that axe's border-box
measurement cannot see); every other finding was a real bug fixed in product
code instead: `aria-expanded` stamped on plain-div context-menu
triggers (the trigger now gates the attribute on the child's effective role),
`aria-orientation` on a `role="group"`, and white text on the user accent
(~3.6:1) — solid text-bearing surfaces now use the decoupled
`--ktab-nav-selection` blue, which holds 4.5:1 with white in both themes for
every accent choice (the same reason the settings sidebar selection ignores
the accent) — and accessible names that contradicted their visible labels
(`label-content-name-mismatch`): the search launcher's name is its visible
placeholder, and the weather widget carries no `aria-label`, so its name is
its visible weather summary.

### Limited to Chromium

Extension loading here uses Chromium's `--load-extension`. A Firefox project
needs the temporary add-on flow (`web-ext run` or a signed build) and its own
harness, so Firefox-only behavior — homepage manifest, thumbnail capture
permission, tab switcher — stays covered by the `verify-*-firefox-*.mjs` probes
until that harness exists. No covered flow is mobile-specific; mobile stays
emulator-first (Vivaldi for Chrome/MV3, Firefox Android for Firefox).

CI runs this suite in the `extension-e2e` job, in parallel with
`extension-checks` in the same workflow, and uploads the report, traces and
screenshots when it fails. It is not part of the required `extension-checks`
gate yet: a Chromium download or browser flake must not block the
compile/test/build loop. Promote it to required once it has a green track
record on `main`.

# Diagnostic bench tooling

These scripts are diagnostic harnesses, not product tests.

- Run only against a clean production build (`bun run build` → `.output/chrome-mv3`).
- Not part of CI. Not run on merge. Not maintained as a test suite.
- Outputs go to `results/*.json` (gitignored, regenerable).
- Throwaway branches prefixed `perf/probe-*` are never merged. They exist to test a hypothesis and are discarded.
- See `docs/perf/diagnosis.md` for the decision record and `docs/perf/appendix.md` for methodology and reproduction commands.

## Icon resolution probes

- `probe-icon-sources.ts` — runs the PRODUCTION resolver (`src/lib/icon-resolver.ts`) against live sites and prints the asset each domain resolves to: source, URL, decoded size, edge-alpha ratio and treatment (app tile vs glyph). It is the proof for "which icon did this domain actually get".
- `probe-image-metrics.ts` — the offline decoder behind it: bun has no canvas, so the browser's fetch→blob→canvas 32×32 edge-ring measurement is reproduced by decoding the PNG bytes directly (node:zlib inflate + PNG unfilter).

Run: `cd apps/extension && bun run scripts/probe-icon-sources.ts`
