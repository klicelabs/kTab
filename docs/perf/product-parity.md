# Product parity — shared visual components

Proof that extracting components into `@ktab/ui/src/product/` did not change the
real newtab.

- Before: `dev` @ `49c3331` (clean worktree, no changes), `chrome-mv3` build, real Playwright/Chromium.
- After: `refactor/ui-product-parity` with the four shared components, same build and same seeds.
- 12 variants (3 corner tiers × light/dark × card/icon) × 2 viewports (1440×900, 390×844) × 3 states (base, hover, focus).
- 432 style/composition readings (9 properties + the box of every surface): **0 differences**.
- 324 pixel crops of the surfaces: **0 differences**.

## How the comparison works

`scripts/capture-product-parity.mjs` measures the computed styles and the box of
every surface, and saves a viewport screenshot. `scripts/compare-product-parity.mjs`
compares the measurements and runs the pixel diff cropped to each surface's box —
the clock and the live widgets (market, player) never enter the count.

The card's media area (`.thumb`) and the quick-link tile (`.dial-card`) stay out
of the pixel diff: the favicon resolves asynchronously, and two captures of the
*same* build already differ there (fallback letter vs generic globe). Their
geometry and every computed style are still measured and compared.

## Measurements table (desktop, base state)

| Variant | Surface | border-radius | corner-shape | padding | height | background | backdrop-filter |
| --- | --- | --- | --- | --- | --- | --- | --- |
| card-light-discreet | cardTile | 0px | superellipse(2) | 0px | 78px | rgba(0, 0, 0, 0) | none |
| card-light-discreet | cardFooter | 0px 0px 10px 10px | superellipse(2) | 0px 10px 7px | 30px | rgba(0, 0, 0, 0) | none |
| card-light-discreet | searchField | 12px | superellipse(2) | 0px | 56px | color(srgb 1 1 1 / 0.288) | url("#liquid-glass-_r_6_") blur(3.6px) saturate(1.058) brightness(1.026) |
| card-light-discreet | toolbarPill | 9999px | superellipse(1) | 0px 12px | 28px | oklab(0.141 0.00136333 -0.00481054 / 0.1) | none |
| card-light-discreet | toolbarShell | 9999px | superellipse(1) | 3px | 36px | color(srgb 1 1 1 / 0.4) | url("#liquid-glass-_r_2_") blur(3.6px) saturate(1.058) brightness(1.026) |
| card-dark-soft | cardTile | 0px | superellipse(2) | 0px | 78px | rgba(0, 0, 0, 0) | none |
| card-dark-soft | cardFooter | 0px 0px 18px 18px | superellipse(2) | 0px 10px 7px | 30px | rgba(0, 0, 0, 0) | none |
| card-dark-soft | searchField | 22px | superellipse(2) | 0px | 56px | oklab(0 0 0 / 0.06) | url("#liquid-glass-_r_6_") blur(3.6px) saturate(1.208) brightness(0.868) |
| card-dark-soft | toolbarPill | 9999px | superellipse(1) | 0px 12px | 28px | oklab(0.961145 0.00004372 0.0000192523 / 0.1) | none |
| card-dark-soft | toolbarShell | 9999px | superellipse(1) | 3px | 36px | oklab(0 0 0 / 0.06) | url("#liquid-glass-_r_2_") blur(3.6px) saturate(1.208) brightness(0.868) |
| card-light-rounded | cardTile | 0px | superellipse(2) | 0px | 78px | rgba(0, 0, 0, 0) | none |
| card-light-rounded | cardFooter | 0px 0px 24px 24px | superellipse(2) | 0px 10px 7px | 30px | rgba(0, 0, 0, 0) | none |
| card-light-rounded | searchField | 28px | superellipse(1) | 0px | 56px | color(srgb 1 1 1 / 0.288) | url("#liquid-glass-_r_6_") blur(3.6px) saturate(1.058) brightness(1.026) |
| card-light-rounded | toolbarPill | 9999px | superellipse(1) | 0px 12px | 28px | oklab(0.141 0.00136333 -0.00481054 / 0.1) | none |
| card-light-rounded | toolbarShell | 9999px | superellipse(1) | 3px | 36px | color(srgb 1 1 1 / 0.4) | url("#liquid-glass-_r_2_") blur(3.6px) saturate(1.058) brightness(1.026) |
| icon-light-soft | cardTile | 0px | superellipse(2) | 0px | 78px | rgba(0, 0, 0, 0) | none |
| icon-light-soft | searchField | 22px | superellipse(2) | 0px | 56px | color(srgb 1 1 1 / 0.288) | url("#liquid-glass-_r_6_") blur(3.6px) saturate(1.058) brightness(1.026) |
| icon-light-soft | toolbarPill | 9999px | superellipse(1) | 0px 12px | 28px | oklab(0.141 0.00136333 -0.00481054 / 0.1) | none |
| icon-light-soft | toolbarShell | 9999px | superellipse(1) | 3px | 36px | color(srgb 1 1 1 / 0.4) | url("#liquid-glass-_r_2_") blur(3.6px) saturate(1.058) brightness(1.026) |
| icon-dark-rounded | cardTile | 0px | superellipse(2) | 0px | 78px | rgba(0, 0, 0, 0) | none |
| icon-dark-rounded | searchField | 28px | superellipse(1) | 0px | 56px | oklab(0 0 0 / 0.06) | url("#liquid-glass-_r_6_") blur(3.6px) saturate(1.208) brightness(0.868) |
| icon-dark-rounded | toolbarPill | 9999px | superellipse(1) | 0px 12px | 28px | oklab(0.961145 0.00004372 0.0000192523 / 0.1) | none |
| icon-dark-rounded | toolbarShell | 9999px | superellipse(1) | 3px | 36px | oklab(0 0 0 / 0.06) | url("#liquid-glass-_r_2_") blur(3.6px) saturate(1.208) brightness(0.868) |

## Side-by-side comparison

Every pair of images uses the same seed, viewport and state. Files live in
`apps/extension/scripts/results/parity-before/` and `parity-after/` (generated,
never committed).

| Variant | Before | After |
| --- | --- | --- |
| card-light-discreet / desktop | `parity-before/card-light-discreet-desktop.png` | `parity-after/card-light-discreet-desktop.png` |
| card-light-discreet / mobile | `parity-before/card-light-discreet-mobile.png` | `parity-after/card-light-discreet-mobile.png` |
| card-dark-soft / desktop | `parity-before/card-dark-soft-desktop.png` | `parity-after/card-dark-soft-desktop.png` |
| card-dark-soft / mobile | `parity-before/card-dark-soft-mobile.png` | `parity-after/card-dark-soft-mobile.png` |
| card-light-rounded / desktop | `parity-before/card-light-rounded-desktop.png` | `parity-after/card-light-rounded-desktop.png` |
| card-light-rounded / mobile | `parity-before/card-light-rounded-mobile.png` | `parity-after/card-light-rounded-mobile.png` |
| icon-light-soft / desktop | `parity-before/icon-light-soft-desktop.png` | `parity-after/icon-light-soft-desktop.png` |
| icon-light-soft / mobile | `parity-before/icon-light-soft-mobile.png` | `parity-after/icon-light-soft-mobile.png` |
| icon-dark-rounded / desktop | `parity-before/icon-dark-rounded-desktop.png` | `parity-after/icon-dark-rounded-desktop.png` |
| icon-dark-rounded / mobile | `parity-before/icon-dark-rounded-mobile.png` | `parity-after/icon-dark-rounded-mobile.png` |

## Reproducing it

```sh
cd apps/extension
node scripts/capture-product-parity.mjs before   # on the baseline branch
node scripts/capture-product-parity.mjs after    # after the extraction
node scripts/compare-product-parity.mjs          # 0 diffs = parity
```

Diagnostic only: it is not part of `bun test --isolate scripts/`.
