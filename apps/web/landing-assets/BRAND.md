# BRAND.md — brand and layout direction

## The Apple bar (non-negotiable)

Target quality: **apple.com/br/iphone-duo** — a museum-gallery page where photography/product carries the page and UI chrome recedes. One accent colour only; huge deliberate whitespace (80px section rhythm); full-bleed alternating light/dark surfaces; body copy 17px; display headlines tight/negative tracking; weight 600 not 700; no decorative gradients; no shadows on cards, buttons or text — the single soft shadow is reserved for product imagery resting on a surface; tiny neutral pill CTAs with a `scale(0.95)` press; responsive `srcset`; reduced motion respected. **Keep Inter.** Do not switch to SF Pro. Read `https://getdesign.md/apple/design-md` for the token analysis and study the iPhone Duo page for scroll-driven, sticky-caption, horizontal-panel storytelling. The five images João sent are the visual references.

kTab-specific override of the Apple token set: the single interactive accent is **neutral ink** (near-black `#1D1D1F` on light, near-white `#F5F5F7` on dark), not Action Blue. CTAs are flat ink pills, never blue, never shadowed.

## Surface and type tokens

| Token | Value | Use |
|---|---|---|
| `canvas` | `#FFFFFF` | Light full-bleed tile |
| `canvas-parchment` | `#F5F5F7` | Alternating light tile, footer |
| `surface-dark` | `#1D1D1F` / `#272729` | Alternating dark tiles |
| `ink` | `#1D1D1F` | All text on light surfaces |
| `ink-on-dark` | `#FFFFFF` | All text on dark surfaces |
| `ink-muted` | `#6E6E73` light / `#CCCCCC` dark | Secondary copy |
| `hairline` | `#E0E0E0` / `#424245` | One-pixel separators only |
| `product-shadow` | `0 3px 30px rgba(0,0,0,0.22)` | Product imagery only, never UI |
| `section-space` | `80px` | Vertical padding of every section |
| `headline-air` | `64px` | Minimum air above a section headline |
| `image-air` | `40px` | Minimum distance from copy to product imagery |
| `hero` | Inter 56px / 600 / −0.02em / 1.07 | Hero title only |
| `section` | Inter 40px / 600 / −0.01em / 1.1 | **Canonical** title size for every section |
| `card-title` | Inter 21px / 600 / −0.01em / 1.2 | Three-card row and carousel captions |
| `body` | Inter 17px / 400 / −0.01em / 1.5 | All paragraphs |
| `caption` | Inter 14px / 400 / −0.01em / 1.45 | Captions, fine print |
| `nav` | Inter 12px / 400 / −0.01em | Nav and utility links |

Radii: full-bleed tiles `0`; utility cards `18px`; pills `9999px`; no in-between values. Buttons ≥44px tall.

## Structure rules

| Section | Rule |
|---|---|
| Nav | Frosted pill, fixed; browser-aware flat install CTA. |
| Hero | Keep current frame and screenshot slot. Replace the screenshot with the real dashboard asset. Badge = avatars + five stars + `Free · No account.` — no rating number. Browser-aware install CTA. |
| Logos / brands | **Remove entirely.** The section titled "Made for the way you work. From the first tab to the last thing you do today." does not ship. No replacement. |
| `A better place to begin.` | **Keep structure EXACTLY.** Only copy and images change. Its dashed-line motif, two-column intro and three-card row stay in place. |
| `Your day, organized from the first page.` | **Keep structure EXACTLY** (the existing `Your day, organized from the first tab.` layout is the reference). Only copy and images change. This is the canonical section-title size. |
| Bottom row | Three cards side by side, one component image each. Never a fourth card. |
| `The little details add up.` | Stays a carousel, but becomes Apple-like: scroll-driven horizontal panels with sticky captions, like iPhone Duo. No portraits, no quotes, no arrow buttons as primary navigation; native scroll with optional 44px circular controls over imagery. |
| Pricing | Three cards: Free / Plus / Pro. See `PRICING.md`. |
| FAQ | Accordions span the **full available width** in one column. No two-column category grid. Reference width/treatment: the attached iPhone Duo FAQ image. |
| Footer | Keep the centred destination row, legal line and clipped `kTab` wordmark. Parchment surface, 64px padding. |

Remove all card and button shadows, all decorative gradients and all blue CTAs. Alternating surface colour is the only section divider.

## Asset assignment by section

| Section | Primary asset | Supporting assets |
|---|---|---|
| Hero | `public/landing/assets/dashboard-full-dark.webp` | `hero-dark.webp`, `hero-light.webp` for alternating tiles |
| A better place to begin. | `component-folders-nested-crop-dark.webp`, `component-search-dark.webp`, `component-widgets-dark.webp` | `component-cards-dark.webp` |
| Your day, organized from the first page. | `component-app-icons-dark.webp`, `component-cards-dark.webp` | `component-folders-nested-dark.webp`, `component-search-dark.webp`, `component-clock-dark.webp`, `component-settings-dark.webp` |
| The little details add up. | `hero-dark.webp` | `component-folders-nested-dark.webp`, `component-cards-dark.webp`, `component-search-dark.webp`, `component-widgets-dark.webp`, `component-settings-dark.webp`, `component-popup-save-dark.webp` |
| Pricing | none — typography and surface only | — |
| FAQ | none — full-width accordions | — |
| Footer | none | — |
| Wallpapers (background tiles / srcset sources) | `public/landing/assets/wallpapers/macos-flow-{dark,light}-{1440,1920,2560}.webp` | derive from these, never re-upscale |

Full paths, dimensions, themes and alt text: `ASSET-MANIFEST.md`.

## Provenance and honesty of the imagery

Every product image is a real capture of the built MV3 extension (`.output/chrome-mv3`, v1.3.5) running in a clean Brave profile at 1440×900 / 1440×1250. Real website screenshots were captured live and seeded as card thumbnails; folders, widgets, settings and the popup are the actual UI. Nothing is a drawn mock. The two macOS wallpapers are the images João supplied (dark and light variants of the same flowing-ribbon wallpaper), downscaled from 4480×3088 and 2031×1400 originals to 1440/1920/2560-wide WebP. No external source URL was supplied for them — do not invent one. If a source URL is later confirmed, add it to the manifest.

## Motion opportunities (read-only proposal)

Filter applied per `find-animation-opportunities`: frequency → purpose → speed → function. Values use the project vocabulary from `packages/ui/src/lib/motion.ts` / `ease.ts` (`EASE.out = cubic-bezier(0.16, 1, 0.3, 1)`; `DURATION.wake = 0.42s`, `panel = 0.26s`, `control = 0.16s`; `SPRING_PRESS = { stiffness: 500, damping: 30, mass: 0.6 }`).

| # | Location | Today | Purpose | Frequency | Proposed motion |
|---|---|---|---|---|---|
| 1 | Hero screenshot | Appears with the page | Preventing a jarring change | First visit | `@starting-style`: `opacity: 0; translateY(12px); scale(0.985)` → settled, `420ms cubic-bezier(0.16, 1, 0.3, 1)`. Reduced motion: opacity only, 120ms. |
| 2 | `The little details add up.` panels | Arrow-driven jump | Explanation / spatial consistency | Occasional | Native `scroll-snap-type: x mandatory`; captions `position: sticky`; no JS easing. Momentum is the browser's. |
| 3 | FAQ accordion | Snaps open | State indication | Occasional | `grid-template-rows: 0fr → 1fr` + `opacity: 0 → 1`, `260ms cubic-bezier(0.16, 1, 0.3, 1)`; chevron `rotate(180deg)` on the same clock. |
| 4 | All CTAs and cards | No press feedback | Feedback | Tens/day | `:active { transform: scale(0.95) }`, `160ms cubic-bezier(0.16, 1, 0.3, 1)`. Subtle enough for the tier. |
| 5 | Pricing tier cards on entry | Pop in together | Preventing a jarring change | Rare | `opacity` + `translateY(16px)`, `420ms`, 60ms stagger, max three cards. Reduced motion: opacity only. |
| 6 | Light/dark wallpaper tile crossfade | Hard cut at surface boundary | Preventing a jarring change | Per scroll | `opacity` 320ms on the image layer only; no scale, no parallax. Reduced motion: instant. |

**Deliberately rejected:**

- Nav pill open/close — keyboard-initiated, 100+/day. Never animate.
- Search field focus — 100+/day; a highlight is enough.
- Animated stock lines inside the product screenshot — functional data being read; decoration hinders.
- Card hover parallax / mouse tracking — decorative on information-dense UI.
- Star-rating badge entrance — no rating to reveal; the badge is static evidence.

Verdict: this page needs six restrained moments, not more. Highest leverage is #2 — it is the structural idea of the page and it carries understanding, not decoration. No SVG animation assets were produced: none of the candidates needed a path draw-on or morph, and inventing one would violate the filter.

## Accessibility reminders

- Focus visible on every interactive element; `prefers-reduced-motion` honoured on every item above.
- Every image has alt text from the manifest; decorative wallpapers use `alt=""`.
- Contrast ≥4.5:1 for body, ≥3:1 for large display text; muted copy on dark uses `#CCCCCC`, not a series grey.
- 360px wide: one column, no sideways scroll except a wide table in its own box.
