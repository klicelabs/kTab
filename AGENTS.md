# Agent Rules

kTab is a local-only MV3 browser dashboard (newtab replacement), pre-launch for Chrome Web Store and Firefox AMO. `apps/extension` is the product: React 19.2.4, TypeScript 5.9.3, WXT 0.20.27, Zustand 5, Tailwind 4.3.2, Base UI 1.6 and motion 13.2. Bun 1.3.13 drives the workspace through Turborepo 2.10.2; Biome 2.5 is the root linter. Manifests and `wxt.config.ts` are the version source of truth — read them instead of trusting this summary.

## Setup and map

- From the root: `bun install --frozen-lockfile` (Bun version pinned in `package.json`).
- `apps/extension/` — `entrypoints/` (newtab, popup, background worker), `src/` (components, stores, lib, hooks, services, styles), `scripts/` (product tests and bench harnesses).
- `packages/ui/` — shared primitives, theme tokens and corner geometry; `packages/db/` — empty Drizzle scaffold; `packages/env/` and `packages/config/` — shared config.
- `apps/web/` — Next.js landing page. `apps/fumadocs/` — docs site. `docs/` — PRODUCT.md, ARCHITECTURE.md, DECISIONS.md and `perf/` only.

## Commands

Run from `apps/extension/`:

- `bun run dev` — WXT dev on strict port 5555; load `.output/chrome-mv3-dev` unpacked. `bun run dev:firefox` for Firefox.
- `bun run build` — Chrome MV3 production build to `.output/chrome-mv3`. Before a performance measurement, preserve existing release archives, run `bunx wxt clean`, then rebuild.
- `bun run compile` — `tsc --noEmit`.
- `bun run zip` / `bun run zip:firefox` — store artifacts. Firefox creates both `ktab-<version>-firefox.zip` and `ktab-<version>-sources.zip` under `.output`; AMO needs both.

From the root: `bun run check` (read-only Biome) and `bun run check:write` (applies fixes intentionally). There is no `check` or `test` script inside `apps/extension`.

## Testing

- Product tests live in `apps/extension/scripts/verify-*.test.ts` and run with `bun test --isolate scripts/` (`bun:test` is built into Bun; no test-runner dependency). Each file's globals stay isolated.
- Add a behavior test for every new feature and every fixed regression.
- `scripts/bench-*.mjs` are diagnostic benchmarks, not tests or CI; see `apps/extension/scripts/README.md`.
- `compile`, product tests and the Chrome build must pass before committing product changes. Run `git diff --check` too. Report failures accurately; existing Biome debt stays reported and cleanup stays scoped to the task. GitHub's `extension-checks` job repeats compile, tests and the Chrome build.

## Dev output freshness

- After product code changes, refresh both Chrome outputs: `.output/chrome-mv3` with `bun run build` and `.output/chrome-mv3-dev` with `bun run dev` (wait for the first build, leave the watcher running). Documentation-only changes need no product build.
- Keep the dev server running between tasks; restart it hidden if stopped. Both output directories are generated, ignored and never committed. The legacy-looking `apps/extension/dev/.output` is not produced by these commands.

## UI rules

- Squircle geometry for every rounded surface: use a `KtabShape` role from `packages/ui/src/lib/shapes.ts` or `.ktab-squircle`. They pair `corner-shape: squircle` with the calibrated `--shape-*-fallback` for engines without support for it. Put new radii in the shared `--shape-*` scale instead of ad-hoc `rounded-*` values. True capsules and circles (toolbar pills, `rounded-full`) remain the documented exceptions in `shapes.ts`.
- In `apps/extension` only, keep the default arrow cursor on every element — buttons, links, tiles, menu rows and text fields included. `tokens.css` enforces it globally; `cursor: pointer` is the one style that must never appear. The landing page and docs do not carry this rule.

## Workflow

1. Inspect `git status`, the current branch and worktrees before editing. Stage explicit paths; preserve unrelated work and other threads' files.
2. Isolate each task in a short-lived branch from approved `main`: `feat/`, `fix/`, `chore/`, `docs/`, `perf/`, `polish/` or `refactor/` plus a short English name. Branch from another task's head only for a declared dependency, and merge in dependency order. Use a worktree only for genuinely concurrent work; prefer the native worktree tool, verify the directory is ignored, and clean it up in the same task. `probe/` and `perf/probe-*` are temporary and never merge.
3. Keep at most two task branches open: one being worked on and one awaiting João's review. Before starting a third, finish, merge or park one. Parked work goes to an `archive/` or `checkpoint/` tag and its branch is deleted — the tag is the memory, the branch list stays readable.
4. Commit in focused Conventional Commits in English (`feat|fix|ui|refactor|i18n|chore|docs|perf(<scope>): <description>`, present tense, under 72 chars, no emojis). Run the checks in Testing before each commit.
5. Present the branch, commits, behavior change, checks and limitations, then wait for João's explicit approval. Passing checks or an approved plan is not merge approval; material new changes need renewed review.
6. A task is done when its approved branch is merged into `main`, verified and deleted — or deliberately parked as a tag. Finish that in the same session instead of leaving reviewed work in a branch. Pushes, releases and store submissions follow João's authorization.

## Release

Routine tasks update Chrome builds only. Keep the current version; create no ZIP, tag, version bump or store submission until João explicitly authorizes a release. Firefox builds are requested when needed for cross-browser validation or release.

For an authorized release:

1. Bump semver in `apps/extension/package.json`.
2. Tag `vX.Y.Z` with an annotated message.
3. `bun run zip` and `bun run zip:firefox`.
4. Submit both Firefox archives plus the Chrome ZIP to CWS and AMO.
5. `git push origin main --tags`.
6. After verifying the new archives, remove older local extension/source ZIPs, per João's preference. Published store versions change only when explicitly requested.

## Guardrails

- Keep generated outputs, browser data, benchmark results, local agent state, `.env` files and secrets out of commits. `CONTRIBUTING.md` holds the human contributor flow and public-release checklist.
- Run builds outside any sandbox; the extension loads from `.output/`.
- Never run `git repack`, `git gc` or `git prune` in this repository — destructive cleanup can take `.git/objects` with it.
- Origin is `klicelabs/ktab`, not the old fork; no force-push.

## Docs

Reference, not required reading. Reach for these only when the question matches:

| Question | File |
|---|---|
| What is this product? Vision, principles, requirements, tone | `docs/PRODUCT.md` |
| Stack, data model, storage, MV3 specifics | `docs/ARCHITECTURE.md` |
| Open decisions (backend, AI, billing, budget, i18n) | `docs/DECISIONS.md` |
| Performance history and constraints | `docs/perf/diagnosis.md` |
