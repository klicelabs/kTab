# Product parity — componentes visuais compartilhados

Prova de que a extração para `@ktab/ui/src/product/` não alterou a newtab real.

- Antes: `dev` @ `49c3331` (worktree limpo, sem alterações), build `chrome-mv3`, Playwright/Chromium real.
- Depois: `refactor/ui-product-parity` com os quatro componentes compartilhados, mesmo build e mesmos seeds.
- 12 variantes (3 tiers de canto × light/dark × card/icon) × 2 viewports (1440×900, 390×844) × 3 estados (base, hover, foco).
- 432 leituras de estilo/composição (9 propriedades + caixa de cada superfície): **0 diferenças**.
- 324 recortes de pixel das superfícies: **0 diferenças**.

## Como a comparação é feita

`scripts/capture-product-parity.mjs` mede os estilos computados e a caixa de cada
superfície, e salva um screenshot da viewport. `scripts/compare-product-parity.mjs`
compara as medidas e faz o diff de pixel recortando apenas a caixa de cada
superfície — o relógio e os widgets ao vivo (mercado, player) nunca entram na
conta.

A área de mídia do card (`.thumb`) e o tile de quick link (`.dial-card`) ficam
fora do diff de pixel: o favicon resolve de forma assíncrona, e duas capturas do
*mesmo* build já diferem ali (letra de fallback vs globo genérico). A geometria e
todos os estilos computados deles continuam medidos e comparados.

## Tabela de medidas (desktop, estado base)

| Variante | Superfície | border-radius | corner-shape | padding | height | background | backdrop-filter |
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

## Comparativo lado a lado

Cada par de imagens usa o mesmo seed, viewport e estado. Arquivos em
`apps/extension/scripts/results/parity-before/` e `parity-after/` (gerados, não commitados).

| Variante | Antes | Depois |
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

## Reprodução

```sh
cd apps/extension
node scripts/capture-product-parity.mjs before   # na branch baseline
node scripts/capture-product-parity.mjs after    # após a extração
node scripts/compare-product-parity.mjs          # 0 diffs = paridade
```

Diagnóstico apenas: não faz parte de `bun test --isolate scripts/`.
