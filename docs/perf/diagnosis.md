# Performance diagnosis — kTab (newtab)

> **Phase closed.** Both dominant root-cause attempts failed with data: the transition gap (~110–146 ms) survived overlays-86%, glass kill-total, storage no-op, commit-phase P1, and async-data kill (§6.5–§6.10) — accepted as structural (scheduler/native, MV3 runtime). The cold-load block survived deferral (FCP halved, real content slower — parked unmerged). **Shipped: P2 overlay-unmount** (cold Preferences open −36%, no warm regression). **Parked unmerged:** P1 commit-phase (no movement), P1-defer (cosmetic FCP only), P3 rename-inline (24→15 commits, ≤5 missed — menu machinery is the floor). The appendix stays as historical evidence; do not extend this file without new measurements.

> Evidence, methodology, and dead hypotheses live in [appendix.md](appendix.md). This file is the decision record.
> Sections keep their original numbers: §2–§6 and §9–§11 moved verbatim to the appendix; cross-refs from here use the form "see appendix §6.5".

---

## 1. Executive summary

Two metrics support the perceived stutter. At boot, one dominant long task of
122–370 ms spans both React commits (see appendix §5); module eval costs ≤53 ms —
code-split alone does not fix it. In transitions (Preferences, tabbar, opening a
folder, going back), a cascade of 4–9 commits with a continuous ~110–145 ms stretch
in the middle; real windows of 165–405 ms.

The block's executor: react-dom effect traversal + native work + mostly idle — not
overlays (see appendix §6.5–§6.6), not glass (see appendix §6.8), not
`storage.set` (see appendix §6.9); of the 5 original hypotheses, 4 fell with data
(see appendix §4). The only measurable product JS in the gap: layout reads inside
passive effects — ≤1% of samples.

The fix programme (§8): **P1** attacks the commit/effect phase of transitions —
layout reads, the commit cascade, the `storage.set` tail; its complement defers
non-critical mounts and the persist hydration at boot. Overlays became P2 —
shrinking the signalled tree by 70–86% does not move the window (see appendix
§6.6). Progress is measured in time (window, gap, self per profile), never in flags
(see appendix §6.7).

## 7. Bottlenecks ranked by impact

1. **Startup long task (122–370 ms depending on the variant, 6/6 runs)** — a continuous post-DCL block: render → commit → effects → persist hydration → re-commit; module eval costs ≤53 ms. One of the two findings that support the perceived "stutter". *Perceived effect:* opening stalls for ~¼–⅓ of a second. Code-split alone does not fix it (§5, §8).
2. **Commit cascade in transitions (Probes 2–5, §6.5–§6.8)** — opening/closing Preferences, navigating the tabbar, opening a folder and going back: 4–9 commits with a continuous ~110–145 ms stretch in the middle; real windows of 165–405 ms; 0 long tasks >50 ms (which is why the old metric missed it). The dominant block **is neither overlay JS nor glass raster**: the CPU profile (§6.5) shows react-dom effect traversal + native work (style/layout/paint) + mostly idle/scheduling, with product components at ≤1% of samples; the overlay A/B (§6.6) shows that shrinking the signalled tree by 70–86% does not move the window; the total glass kill (§6.8, Front A) moves neither gap nor window; and the gap persists with a real GPU (§6.8, Front B). Backdrop raster is expensive per mounted surface (~4 ms in software, §6.8 Front C), but the measured transitions mount ~0 glass surfaces. The wide tree with mounted overlays exists and costs mount/commit (fuel), but the clock is driven by scheduling and the commit phase — and the fiber counts in §6 include stale flags (§6.7). *Perceived effect:* every transition hitches for ~¼ of a second. Fix target: §8 P1 (confirmed).
3. **Re-renders during drag and rename (26–27 commits, 44–46k fibers per gesture)** — high in count, but with no long tasks, 104–120 fps, and provably amortised by guards (H3). Perceived impact today: low. Worth attention if the grid grows (100+ cards).
4. **Rename fires ~25 commits/38k fibers for ~10 keystrokes** — most likely one commit per keystroke with wide subscribers. No long tasks; future pain on weak machines.
5. **Nothing else** — scroll and marquee: pinned at ~120 fps, commits amortised.

## 8. Fix recommendations (do not implement on this branch)

**Rewritten in the 4th round.** Probe 2's programme told us to attack overlays as
the P1 of transitions. The 4th round tested the hypothesis twice, with two
independent methods, and it lost both times: the block's executor is not overlays
(CPU profile, §6.5) and removing 70–86% of the signalled tree does not move the
window (A/B, §6.6). Keeping the old #1 as P1 would mean implementing against the
data. The corrected programme follows.

**Confirmed in the 5th round (§6.8).** The alternative hypothesis (glass raster in
the block) was tested on three fronts and discarded for the current transitions:
total glass kill moves neither gap nor window (A), and the gap persists with a real
GPU (B). The P1 below **is confirmed** — with the note "glass hypothesis discarded
by data". What the 5th round added is a scoped item (#7): backdrop raster costs
~4 ms per folder surface mounted in software — irrelevant in the measured
transitions (~0 surfaces), relevant in folders with dozens of subfolders. Glass will
not be removed from the product under any hypothesis (product decision);
optimisation, if it comes, is about the mount strategy, not removal.

**Confirmed in the 6th round (§6.9).** The remaining hypothesis for the majority
`(idle)` (the `storage.set` IPC fence) was tested with the writer as a no-op and
discarded: gap 0% on close-prefs, idle 72.5%→72.3%. No write lands inside the
measured window under any condition. The P1 below remains the best available
target — with the notes "glass hypothesis discarded by data" and "idle not
explained by storage; deferred".

| # | What | Cost | Risk | Expected gain |
| --- | --- | --- | --- | --- |
| 1 | **Attack the commit/effect phase of transitions (P1 confirmed in the 5th round)**: (a) remove forced layout reads inside effects — `LiquidGlass.measure` (`getBoundingClientRect` + `getComputedStyle` per surface on every commit that touches it) and `GoToTopButton.measureScroll`/`secondRowCells` (`offsetTop`); measure once per geometry and subscribe a `ResizeObserver` only where it changes; (b) displacement maps: containing bulk regeneration at mount is valid hygiene, but **it is not the transition driver** — the total kill removes 2–6 ms/rep and the gap does not move (§6.8 Front A); keep the per-geometry cache, promise no window; (c) reduce the cascade from 8 to fewer commits per gesture by batching store updates that currently chain through passive effects (commit spacing did not change with an 86% smaller tree — it is scheduling, not work); (d) take the `storage.set` tail off the perceived critical path (anomalous 231–283 ms reps on open-folder are post-write waiting). Instrument with `bench-transition-cpuprofile.mjs` itself: the fix works if the `(program)`+effects self per gap falls, not if the flags fall | M | M (store batching changes undo semantics — cover with the history tests) | The only candidate with causal support for the reported symptom (stuttering transitions): it attacks the executor measured in §6.5, with glass discarded in §6.8 and the storage fence discarded in §6.9. **P1 (confirmed; idle not explained by storage — deferred)** |
| 2 | **Break the post-DCL block**: mount non-critical subtrees (clock, greeting, quick-links, dialogs, settings panel) only after the first paint (`requestIdleCallback`/staggered rAF) and resolve persist hydration in idle — the hydration re-commit costs 58–145 ms and re-renders the whole tree (§5, §6.1) | S/M | Low/M (late widget flash; hydration edge) | Directly attacks the dominant long task (122–370 ms spanning both commits). **P1 (kept)** |
| 3 | Code-split the newtab chunk (dynamic import of the same subtrees) | M | M (hydration edge; late widget flash) | **Complement, not a fix**: module eval contributes ≤53 ms and V8 compile is already ~0 — split alone does not remove the measured long task (§5). It shrinks bytes on the critical path and enables the lazy mount of #2. **P1-complement (kept)** |
| 4 | **Tree hygiene: unmount closed overlays, V1 style (demoted from P1 to P2) — IMPLEMENTED and measured (`perf/p2-unmount-overlays`)**: `SettingsMotionSidebar` returns `null` with `phase === "closed"`; `ContextMenuContent` returns `null` with `!context.open`; mount-open skips the initial `inert` (the §6.6 footgun ported from the throwaway). Measured (clean build, same machine/era, 3+3 reps): first cold open 460→293 ms window (**−36%**) and 392→283 ms blocked (−28%); warm reopen 245/164→164/164 ms (**no regression**); close 248→257 (+3.6%, inside the 5% ceiling); tabbar −1.8%, folder −4.0%, back −7.7% (~0 gain expected, no regression); commits open +3 / close +1 (V1 costs already documented); fibers −39%…−86%. No idle warm-up — cold already wins without it, by data, not by fear. Footgun verified live (slot without `inert` after mount-open; the "Show site titles" Switch flips `true→false` on click; the slot disappears on close) + regression test `verify-p2-unmount.test.ts`. Context-menu open latency: **not measured** (no bench gesture opens a menu) — residual risk kept | S (3 files + 1 test) | Low (shipping conditions met; menu latency stays residual) | Real, localised gain: Preferences open + a smaller tree. **P2 shipped** |
| 5 | Inline rename: uncontrolled input until commit (Enter) instead of writing to the store per keystroke | S | Low | 25 → ~2 commits per rename. **P3 (kept)** |
| 6 | When the grid grows: row virtualisation outside the viewport | M | M | Only if card count → 100+. **P4 (kept)** |
| 7 | **Mount cost of glass surfaces (new, scoped — 5th round, §6.8 Front C)**: navigating to a folder with 30 subfolders costs +120 ms/+184 ms blocked vs 30 sites; the kill removes ~105/~110 ms → ~4 ms per surface in software raster. **It is not P1** (the measured transitions mount ~0 surfaces) and **it does not involve removing glass**. If subfolder-dense folders become a complaint: (i) reduce displacement regeneration to once per geometry/surface; (ii) share the map per size class; (iii) a GPU path for displacement instead of canvas `toDataURL` | S/M | Low (optimisation contained in the material; glass preserved by construction) | Only pays off in folders with many subfolders. **P3 scoped (new)** |

**Unification (answer to the 4th round, confirmed in the 5th):** cold load and
transitions do NOT share a target — they share only the "wide tree" theme. Boot is
a render→commit→hydration block (attack with #2); transitions are a scheduled
cascade + commit effects + native work (attack with #1, confirmed). Overlays became
#4 (P2): valid hygiene, no transition promise. Glass became #7 (P3 scoped): a real
per-mounted-surface cost, irrelevant in the current transitions. The methodological
correction in §6.7 redefines how progress is measured: **the criterion for a
transition fix is the input→settle window and the self per gap in the CPU profile,
never the flag count** — flags fall 86% without the clock moving.

**Honest residual risks:** (a) the majority `(idle)` in the gap (20–90% per rep) is
not distinguished between compositor-fence waiting and scheduler idleness — a trace
(`chrome://tracing`) would decide it, outside this scope; the headless-artifact
suspicion was **discarded** (the gap persists headed, §6.8 Front B) and the
`storage.set` IPC-fence suspicion was **discarded** (gap and idle unchanged with the
writer as a no-op, §6.9); (b) context-menu open latency per variant: not measured;
(c) idle warm-up of V1: not tested; (d) the watchdog's `blockedMs` has high variance
at n=3 (e.g. tabbar baseline 108 ms vs V1 0 ms; anomalous rep-1 of 387–480 ms on
`back` on both sides of the glass A/B) — windows are the robust signal, gaps are
context; (e) the glass per-surface cost was measured only in software raster
(headless) — the number on a real GPU should be lower, not measured per surface
headed.
