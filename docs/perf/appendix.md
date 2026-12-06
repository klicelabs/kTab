# Performance evidence — kTab (newtab)

> **Status: closed, historical record.** The decision record is
> [`diagnosis.md`](diagnosis.md); this file keeps the evidence behind it so the
> experiments below are never paid for twice. Section numbers are the original
> ones, because `diagnosis.md` cross-refs them ("see appendix §6.5").
>
> Method in one line: real Chromium with the built MV3 extension loaded, a clean
> profile per run, alternating variants to remove order bias, median of 3 (or 5)
> reps, raw output in `apps/extension/scripts/results/*.json` (not committed).

## §2 Method

- **Automated** — `bench-lib.mjs` (shared harness) plus Playwright benches in
  `apps/extension/scripts/`: React commit counter via the DevTools hook, a
  `chrome.storage.local.set` interceptor in the page world, long-task
  `PerformanceObserver`, rAF FPS sampler, grid-ready observer. Later rounds added a
  full timeline (trusted input → every commit → settle) and CDP CPU profiles.
- **Static** — grep/reading of product code: store consumption (selector vs none),
  persist path (coalescing), dnd mechanism (native HTML5 drag, not pointer events),
  marquee throttling (rAF).
- **Golden rule** — every measurement 3× (or 5×), median reported.

## §3 Per-interaction medians

3 reps, 30 cards in the active folder, 1600×900, Chromium headless-new:

| Interaction | Duration (ms) | Commits | Fibers re-rendered | Long tasks | `storage.set` |
|---|---:|---:|---:|---:|---:|
| Open Preferences | 758 | 4 | 6 155 | 0 | 0 |
| Switch accent colour | 414 | 5 | 8 348 | 0 | 1 |
| Switch material (glass↔flat) | 482 | 8 | 12 958 | 0 | 1 |
| Dark/light toggle | 494 | 6 | 9 825 | 1 (72 ms) | 1 |
| Drag 1 card in the grid | 937 | 26 | 44 498 | 0 | 1 |
| Marquee 3 cards | 967 | 10 | 16 756 | 0 | 0 |
| Marquee 10 cards | 973 | 13 | 21 881 | 0 | 0 |
| Marquee 20 cards | 1 040 | 19 | 32 179 | 0 | 0 |
| Open grid folder | 447 | 8 | 8 134 | 0 | 1 |
| Navigate tabbar | 467 | 8 | 8 758 | 0 | 1 |
| Rename card (menu → type → Enter) | 649 | 25 | 38 861 | 0 | 1 |
| Drag folder on the tabbar | 782 | 11 | 18 414 | 0 | 1 |

**Cold load** (alternating empty → seeded → seeded-cold × 3, clean profile per run):

| Metric | empty (1st load, no data) | seeded-cold (1st load, data) | seeded (2nd load, data) |
|---|---:|---:|---:|
| DCL / load | 153 / 155 ms | 107 / 110 ms | 258 / 259 ms |
| FCP | 856 ms (796–980) | 740 ms (740–880) | 548 ms (364–596) |
| Grid interactive (proxy) | n/a | 335 ms | 378 ms |
| `ScriptDuration` (CDP) | 328 ms | 217 ms | 82 ms |
| Startup long tasks (total) | 343 ms (275–400) | 238 ms (233–260) | 129 ms (115–139) |

Decomposition of empty ↔ seeded: the old FCP gap is **~192 ms of warm codecache**
(2nd load, `ScriptDuration` 217→82 ms) plus **~116 ms of "data effect" that sits
inside the variance** (184 ms spread on empty). Counter-intuitively, the first-run
empty state renders **more expensively** than the hydrated one: long tasks 343 vs
238/129 ms, `ScriptDuration` 328 vs 217/82 ms.

**FPS by material** (headed, CPU throttle 4×, 40 active `backdrop-filter` nodes in glass):

| Workload | glass 4× | flat 4× | glass 1× | flat 1× |
|---|---:|---:|---:|---:|
| Card drag | 65.3 | 65.6 | 115.7 | 114.3 |
| Grid scroll | 117.8 | 119.3 | 120 | 120 |
| Marquee | 107.2 | 106.1 | 119 | 118.2 |

## §4 Hypotheses tested

- **H1 — mass `backdrop-filter` / liquid glass → DISCARDED.** Glass vs flat are
  virtually identical even at 4× slower CPU (drag 65.3 vs 65.6 fps, scroll 117.8 vs
  119.3, marquee 107.2 vs 106.1) with 40 backdrop nodes active vs 0. Unthrottled both
  pin at 114–120 fps.
- **H2 — Zustand without selector → DISCARDED.** Full sweep of
  `apps/extension/src`: **159** store-hook usages, **0** without a selector.
  Reinforcing measurement: switching the accent colour (irrelevant to the grid) costs
  5 commits / 8 348 fibers — localised, not whole-tree.
- **H3 — marquee/dnd re-running hit-testing on unthrottled pointermove → DISCARDED.**
  dnd uses native HTML5 drag: `pointermove` fires **2–3 times per whole drag**
  (12 drags). Marquee uses **91 events/3 s (~30/s)** inside rAF. Multiplying
  `dragover` by 4.2 (43 → 180 per drag) changes commits 22 → 23 (1.0×): one render
  per target/zone change, the rest collapsed by a `lastApplied` stamp.
- **H4 — `chrome.storage.local` write storm during drag → DISCARDED.** 200 ms
  trailing coalescing works: **12/12 drags produced exactly one coalesced write**.
  Marquee 0 writes; every other interaction 1.
- **H5 — 655 KB bundle without code splitting → CONFIRMED WITH A CAVEAT.** The
  `chunks/newtab-*.js` chunk is 644 KB (+276 KB shared `globals`) and runs as one
  block, but the causal chain holds only for **module eval: ≤53 ms** of long task,
  with V8 compile ~0. The dominant long task starts **after DCL** and spans both
  React commits — render + commit + persist hydration (§5).

## §5 Startup long-task decomposition (Probe 1)

Startup split into three segments with anchors registered in the page world, no
product code touched: **T0→T1** module eval (navigation → DCL), **T1→T2** React
mount (DCL → first `onCommitFiberRoot`), **T2→T3** post-mount → paint (double rAF,
FCP cross-check). The `segmentOrderOk` guard (DCL < commit1) passed 6/6 runs, so no
throwaway probe branch was needed.

| Run | module eval | mount→commit1 | post-mount→paint | total | commit1→commit2 |
|---|---:|---:|---:|---:|---:|
| **empty (median)** | **167** | **142** | **209** | **516** | **145** |
| **seeded (median)** | **259** | **93** | **98** | **427** | **58** |

- The dominant long task is **not module eval**: 6/6 runs it starts after DCL and
  spans commit1 and commit2 — the continuous block render → commit → effects →
  persist hydration → re-commit.
- Module eval produces its own long task only sometimes, and small: **51–53 ms**.
- Hydration re-render (commit1→commit2) costs **145 ms empty vs 58 ms seeded**.
- Consequence: code-split alone cannot remove the measured long task; the path is
  deferring non-critical subtrees past first paint and moving persist hydration to idle.

## §6 Transitions (Probe 2), condensed

**§6.3 Shape of a transition** — input→commit1 is fast (3–19 ms); the cost is the
queue of re-renders the gesture sets off. Commit spacing repeats the same structure:
1–2 fast commits → **one continuous ~110–145 ms stretch between two commits** → 2–4
small tail commits. Real windows 165–405 ms, with **0 long tasks >50 ms**, which is
why the old long-task metric saw nothing. The first Preferences open is the
exception: 309 ms blocked (chunk load + first mount), 0–33 ms warm.

**§6.1–§6.2 What re-renders** — the closed Settings panel and context menu are
mounted and re-rendered during boot and during every folder navigation; the cost is
parent-propagated tree descent, not missing selectors. Removing `<EmptyLanding>`
entirely moved commit1→commit2 by only −12% (112.7→99.0 ms) — **not the culprit**.

**§6.5 Attribution of the dominant gap (CPU profile)** — top self time inside the
gap: `(idle)` 20–90% per rep, `(program)` (native style/layout/paint) 9–30%, and
the only measurable product JS is layout reading inside passive effects
(`LiquidGlass.measure` → `getBoundingClientRect`/`getComputedStyle`,
`GoToTopButton.measureScroll`) plus glass displacement regeneration (`toDataURL`).
**No product component exceeds ~1% of samples** in any interaction; 91–93% of native
work has no bundle ancestor.

**§6.6 Overlay A/B (unmount vs memo-isolate)** — medians of 3 reps:

| Metric | baseline | V1 unmount | V2 isolate |
|---|---:|---:|---:|
| Tabbar window (ms) | 222 | 215 (−3%) | 215 (−3%) |
| Tabbar fibers | 11 018 | 1 579 (−86%) | 11 022 (0%) |
| Open folder window (ms) | 221 | 214 (−3%) | 222 (0%) |
| Back window (ms) | 233 | 216 (−7%) | 226 (−3%) |
| Close Preferences window (ms) | 249 | 249 (0%) | 247 (−1%) |
| First Preferences open (ms) | 393 | 275 (**−30%**) | 392 (0%) |
| First open blocked (ms) | 366 | 266 (−27%) | 342 (−7%) |
| Commits close / open | 5 / 4 | 6 (+1) / 7 (+3) | 5 / 4 |

Cutting 70–86% of the signalled tree does not move the transition clock; the unmount
does win the cold first open by 30%.

**§6.7 Methodological correction — fiber flags ≠ re-renders.** Real execution
counters show **0 renders** of menu items on close while the flag walk reports 2 820
`ContextMenuItem` + 2 820 bases — stale `PerformedWork` bits on fibers that were
never revisited. Every "fibers re-rendered" figure in this record is therefore
**width of the signalled tree (fresh + stale)**, not work performed. Timings and CPU
profiles are unaffected.

**§6.8 Glass in transitions** — product decision: glass is semantic and is never
removed. Measured on three fronts:

| Front | Result |
| --- | --- |
| A — kill all glass | gap 141→145, 114→117, 139→138 ms; windows ±4% → **glass discarded** as the transition bottleneck |
| B — headed with a real GPU | gap and window unchanged (0–4%) → **real cost, not a headless artifact** |
| C — mount 30 folder cards with glass | window 218→**338 ms**, blocked 108→**292 ms**; killing glass takes it to 233/182 → **~4 ms of backdrop raster per mounted surface** in software |

**§6.9 No-persist probe** — with the Zustand writer turned into a no-op (zero storage
IPC, including the quota preflight), the gap is unchanged: close-prefs 146→146 ms
(0%), idle share 72.5%→72.3%, and `storageSets = 0` inside the measured windows in
both conditions. **The `(idle)` is not a `storage.set` fence**; the remaining
suspect is compositor waiting vs scheduler idleness, which only a
`chrome://tracing` run would settle.

## §9 What is not worth optimising (prevents wasted work)

- **Removing or reducing glass** — zero cost in the measured transitions (H1, and
  §6.8 Front A); mounting surfaces costs ~4 ms each in software, which only matters
  for folders with dozens of subfolders (§8 #7).
- **Adding Zustand selectors** — already in place at 159/159 consumption points (H2).
- **Throttling pointermove/dragover or "rAF-ifying" dnd** — native drag produces no
  flood and the guards already collapse dragover ×4.2 into commits ×1.0 (H3).
- **Touching persist/coalescing** — one write per gesture, proven over 12 drags (H4).
- **Optimising grid scroll** — pinned at 120 fps with and without throttle.
- **Pure code-split as a cold-load fix** — the dominant long task is not bundle
  evaluation (§5).
- **Rewriting the EmptyLanding** — removing it entirely changes commit1→commit2 by
  only −12% (§6.2).

## §10 Honest uncertainties

- Empty vs seeded cold load is **resolved**: ~192 ms warm codecache + ~116 ms data
  effect inside the variance (§3).
- Absolute segment values in §5 have high variance at n=3; the robust signal is the
  long-task allocation per window, consistent 6/6 runs.
- FCP in the decompose bench captured only part of the runs (missing paint entry);
  canonical FCP values are the cold-load ones.
- The decompose bench has no `seeded-cold` variant, so the codecache × hydration
  interaction inside the segments was not isolated.
- n=3 reps per interaction with high blocked-time variance (tabbar 0–159 ms, back
  65–115 ms); the structural pattern — 4–9 commit cascade + one dominant block +
  the cast of mounted closed overlays — is stable across reps and builds.
- input→commit1 has a CDP latency floor (~5–15 ms), so the 3–19 ms readings are an
  upper bound.
- Settle = the last instrumented activity; effective paint per window is not
  observed directly. Watchdog gaps are quantised by rAF (~16.9 ms).
- One Front B round was discarded for contamination (a bench seed imported another
  bench's `main()`, spawning a second Chromium); the quoted numbers are from the
  clean round.
- The React DevTools Profiler UI was not used; counts come from the same internal
  signal (devtools hook + `PerformedWork`), deterministic and reproducible.

## §11 Environment

Chromium 153.0.8010.12 (headless-new) unless a bench is marked headed; extension
built as `chrome-mv3` from the branch under test, clean profile per run, no other
extension loaded. FPS benches run headed with CDP `Emulation.setCPUThrottlingRate`
at 4× to represent mid-range hardware.
