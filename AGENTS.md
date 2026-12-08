# Agent Rules

kTab is a local-only MV3 browser dashboard (newtab replacement), pre-launch for Chrome Web Store and Firefox AMO. `apps/extension` is the product: React 19.2.4, TypeScript 5.9.3, WXT 0.20.27, Zustand 5, Tailwind 4.3.2, Base UI 1.6 and motion 13.2. Bun 1.3.13 drives the workspace through Turborepo 2.10.2; Biome 2.5 is the root linter. Manifests and `wxt.config.ts` are the version source of truth — read them instead of trusting this summary.

## First move

A message that is not a work request — a greeting, a question about the product, an
opinion, a thank-you — needs **no repository reading**. Answer it from the context
you already have.

Touch tools only when the answer lives in the repository, and only the part that
holds it:

- **Before editing** — check `git status`, the current branch and worktrees
  (Workflow §1). That check belongs to the edit, not to the start of the session.
- **A question about specific code, config, version or history** — read those
  files, or that commit. One targeted `grep`/`read` beats exploring the tree.
- **Never a survey as a warm-up**: no `ls` of the repo, no `git log`/`git status`
  "to get oriented", no reading of files the task never mentions.
- **Never twice for the same fact.** If a value, path or flag was already read in
  this session, it is still that value until something says otherwise.

A short reply that changes nothing is a correct reply.

## Setup and map

- From the root: `bun install --frozen-lockfile` (Bun version pinned in `package.json`).
- `apps/extension/` — `entrypoints/` (newtab, popup, background worker), `src/` (components, stores, lib, hooks, services, styles), `scripts/` (product tests and bench harnesses).
- `packages/ui/` — shared primitives, theme tokens and corner geometry; `packages/db/` — empty Drizzle scaffold; `packages/env/` and `packages/config/` — shared config.
- `apps/web/` — Next.js landing page. `apps/fumadocs/` — docs site. `docs/` — PRODUCT.md, ARCHITECTURE.md, DECISIONS.md and `perf/` only.

## Code graph

`graphify-out/` holds a knowledge graph of this repo: nodes are files and symbols,
edges are calls and imports, communities are subsystems. `graphify-out/graph.html`
is the browsable map and `graphify-out/GRAPH_REPORT.md` the audit report. Both are
generated, gitignored and never committed.

Nothing rebuilds it on its own. A stale graph is worse than none: it answers
confidently about code that has moved, so an agent that trusts it without checking
the date wastes the very read it was trying to save.

Rebuild when a task changes product structure — files added, moved or deleted, or
exports and call paths rewired. Documentation-only work needs no rebuild, and a
rebuild after every commit is waste.

```bash
graphify update .    # AST only, no LLM and no API key; ~1 min for this repo
graphify query "where does the newtab mount the grid"
graphify path "captureThumbnail" "persist"
graphify explain "fitCellWidth"
```

Use it to find the files worth reading, then read them. The graph is a map, not a
source: never quote it as evidence about behaviour.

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

## Code quality

- Search before adding: constants, types, helpers, hooks, components, styles and motion values usually exist already. Import them; a second copy is a bug, not a convenience. Shared UI, tokens, material and motion live in `@ktab/ui/`; product logic in `apps/extension/src/lib/` and `src/services/`; state in `src/stores/`; cross-view UI in `src/components/shared/`.
- Keep one owner per behavior: setup writes go through `src/lib/storage.ts`, IndexedDB mutations through the shared write lock, thumbnail capture through the background queue, and icon verdicts through `src/lib/icon-resolver.ts`. Join the existing route rather than opening a parallel one; `docs/ARCHITECTURE.md` is the map, so read it before changing storage, state, capture or search.
- Extract on the second duplication, not the first use: put the shared version in the nearest module above both callers, switch every caller and delete the original. Do not leave a wrapper that only forwards.
- Ready-made components: beUI first, shadcn/ui as the fallback. beUI already ships the motion and behavior the product uses; pull from shadcn only when the beUI catalogue does not have the component, and check that catalogue before running `shadcn add`. Base UI stays the primitive underneath both. Purely structural components (input, label, separator) may come straight from shadcn/Base UI without passing through beUI. Everything lands in `@ktab/ui`, adapted to the shared tokens, squircle geometry, named motion and the cursor rule. The `components.json` in `packages/ui` carries both registries (`@beui`, `@glasscn`) so `shadcn add` works from that package regardless of the app.
- Design deep modules: a small interface with substantial behavior behind it. The interface includes types, invariants, error modes and required order, and tests cross that same interface. Accept dependencies instead of creating them inside; return results instead of mutating caller state. Introduce a new abstraction only when a second concrete implementation exists.
- Never store derived state. Compute it from the owning store — folders, cards and `itemOrder` in `useSetupStore`, session-only UI in `src/stores/` — and keep structural mutations atomic. Keep a mirror only where `docs/ARCHITECTURE.md` documents one.
- Use named values over literals: `--shape-*` and `--radius` for corners, `packages/ui/src/lib/motion.ts` and `ease.ts` for timing, `src/lib/constants.ts` for product limits and `cn()` from `@ktab/ui/lib/utils` for conditional classes. A new raw duration, easing, radius or limit needs a reason in a comment.
- Use one name per concept and follow the vocabulary already in code and `docs/ARCHITECTURE.md` (setup, card, folder, thumbnail, shape role). Rename at the source instead of adding an alias, and avoid catch-alls like data, info, temp or helper.
- Refactor in the same commit as the change that needs it: update every caller of a shared module, remove dead exports, and update the relevant doc when a contract changes. Reuse fixtures from `scripts/fixtures/` and test through the module's interface, asserting behavior rather than internal shape.

## Dev output freshness

- After product code changes, refresh both Chrome outputs: `.output/chrome-mv3` with `bun run build` and `.output/chrome-mv3-dev` with `bun run dev` (wait for the first build, leave the watcher running). Documentation-only changes need no product build.
- Keep the dev server running between tasks; restart it hidden if stopped. Both output directories are generated, ignored and never committed. The legacy-looking `apps/extension/dev/.output` is not produced by these commands.

## UI rules

- Squircle geometry for every rounded surface: use a `KtabShape` role from `packages/ui/src/lib/shapes.ts` or `.ktab-squircle`. They pair `corner-shape: squircle` with the calibrated `--shape-*-fallback` for engines without support for it. Put new radii in the shared `--shape-*` scale instead of ad-hoc `rounded-*` values. True capsules and circles (toolbar pills, `rounded-full`) remain the documented exceptions in `shapes.ts`.
- In `apps/extension` only, keep the default arrow cursor on every element — buttons, links, tiles and menu rows included. The one documented exception is `cursor: text` on editable fields (`input`, `textarea`, `[contenteditable]` and Select/Combobox search inputs), declared once in `packages/ui/src/styles/product.css` next to the global rule. `cursor: pointer` is the one style that must never appear. The landing page and docs do not carry this rule.

## Workflow

1. Inspect `git status`, the current branch and worktrees before editing. Stage explicit paths; preserve unrelated work and other threads' files.
2. Isolate each task in a short-lived branch from approved `main`: `feat/`, `fix/`, `chore/`, `docs/`, `perf/`, `polish/` or `refactor/` plus a short English name. Branch from another task's head only for a declared dependency, and merge in dependency order. Use a worktree only for genuinely concurrent work; prefer the native worktree tool, verify the directory is ignored, and clean it up in the same task. `probe/` and `perf/probe-*` are temporary and never merge.
3. Keep at most two task branches open: one being worked on and one awaiting João's review. Before starting a third, finish, merge or park one. Parked work goes to an `archive/` or `checkpoint/` tag and its branch is deleted — the tag is the memory, the branch list stays readable.
4. Commit in focused Conventional Commits in English (`feat|fix|ui|refactor|i18n|chore|docs|perf(<scope>): <description>`, present tense, under 72 chars, no emojis). Run the checks in Testing before each commit.
5. Present the branch, commits, behavior change, checks and limitations, then wait for João's explicit approval. Passing checks or an approved plan is not merge approval; material new changes need renewed review.
6. A task is done when its approved branch is merged into `main`, verified and deleted — or deliberately parked as a tag. Finish that in the same session instead of leaving reviewed work in a branch. Pushes, releases and store submissions follow João's authorization.

## Branching and integration

`main` is the only long-lived branch and is always shippable: it is the commit the store archives come from. There is no `dev` integration branch — a branch every task merges into becomes a dump, and a dump cannot be tagged, reviewed or reverted as one unit.

- **Every task is a PR into `main`.** Branch from a fresh `main`, push, `gh pr create --base main`, wait for the `extension-checks` job (compile, product tests, Chrome build) to pass, then `gh pr merge --squash --delete-branch`. Local `git merge` into `main` is the exception, not the route; use it only when `gh` is unavailable and say so in the report.
- **Squash, one commit per task.** The PR title follows Conventional Commits and becomes the commit on `main`; the branch carries the work-in-progress history.
- **Solo PRs are still PRs.** There is no reviewer, but the pull request is what binds a CI run, the written "why", and a revertable unit together. Approval still comes from João before the merge, exactly as above.
- **`main` is protected on GitHub:** require a pull request and a passing `extension-checks` check before merging. Direct pushes to `main` are a defect, not a shortcut.
- **Hotfixes start from `main`,** never from an older branch, and get their own tag.

### Task loop (copy-paste)

```bash
# 1. start — always from an up-to-date main
git switch main && git pull --ff-only
git switch -c fix/short-english-name

# 2. work; before every commit
cd apps/extension && bun run compile && bun test --isolate scripts/ && bun run build

# 3. ship — the pull request is the only way into main
git push -u origin HEAD
gh pr create --fill --base main     # --fill copies the commit message
gh pr checks --watch                # wait for extension-checks to go green
gh pr merge --squash --delete-branch

# 4. back to the start
git switch main && git pull --ff-only
```

The loop has three invariants: **one PR = one task = one squash commit on `main`**;
the title in Conventional Commits, because that is what becomes the commit message;
and a red `main` outranks any new task.

Two aliases shorten it (paste once per machine — they live in `~/.gitconfig`,
outside the repository):

```bash
git config --global alias.nb '!f() { git switch main && git pull --ff-only && git switch -c "$1"; }; f'
git config --global alias.ship '!git push -u origin HEAD && gh pr create --fill --base main && gh pr checks --watch'
```

The merge stays **out** of the alias on purpose: that is the approval moment.
Automating the merge is how pushing straight to `main` comes back.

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
| What a product term means | `GLOSSARY.md` |
| Performance history and constraints | `docs/perf/diagnosis.md` |
