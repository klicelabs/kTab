# BRAND.md — brand and layout direction

## The Apple bar (non-negotiable)

Target quality: **apple.com/br/iphone-duo** — a museum-gallery page where photography/product carries the page and UI chrome recedes. One accent colour only; huge deliberate whitespace; full-bleed alternating light/dark surfaces; body copy 17px; display headlines tight/negative tracking; weight 600 not 700; no decorative gradients; no shadows on cards, buttons or text — the single soft shadow is reserved for product imagery resting on a surface; tiny neutral pill CTAs with a `scale(0.95)` press; responsive `srcset`; reduced motion respected. **Keep Inter.** Do not switch to SF Pro.

kTab-specific override of the Apple token set: the single interactive accent is **neutral ink** (near-black `#1D1D1F` on light, near-white `#F5F5F7` on dark), not Action Blue. CTAs are flat ink pills, never blue, never shadowed.

The default-cursor and squircle rules in the root `AGENTS.md` apply to the extension only. They do not apply to this landing page or the docs site.

## Surface and type tokens

Values live in `apps/web/src/index.css` (`:root` and `.dark`). This table is the reference, not a second source.

| Token | Value | Use |
|---|---|---|
| `--landing-surface-white` | `#FFFFFF` light / `#000000` dark | Primary full-bleed tile |
| `--landing-surface-parchment` | `#F5F5F7` light / `#101012` dark | Alternating tile, save section, footer |
| `--landing-surface-stage` | `#0B0B0D` light / `#050506` dark | Product stage behind the live UI |
| `--landing-ink` | `#1D1D1F` light / `#F5F5F7` dark | All text and the pill CTA |
| `--landing-ink-muted` | `#5C5C61` light / `#A1A1A6` dark | Secondary copy |
| `--landing-hairline` | `rgb(0 0 0 / 0.10)` light / `rgb(255 255 255 / 0.14)` dark | One-pixel separators only |
| `--landing-section-space` | `clamp(5rem, 2.5rem + 5.5vw, 8.5rem)` | Vertical padding of every section |
| `--landing-headline-air` | `clamp(2.5rem, 1.5rem + 3vw, 4rem)` | Air between a section head and its content |
| `--landing-image-air` | `clamp(2.75rem, 1.5rem + 3.5vw, 4.5rem)` | Minimum distance from copy to product UI |
| `--landing-radius-media` | `22px` desktop / `18px` mobile | Product stages, cards, media frames |

| Type role | Size / weight / tracking / line height | Class |
|---|---|---|
| Hero title | `clamp(2.625rem, 1.5rem + 4.2vw, 4.25rem)` / 600 / −0.032em / 1.05 | `landing-hero-title` |
| Section title | `clamp(2rem, 1.4rem + 2.2vw, 3rem)` / 600 / −0.025em / 1.08 | `landing-title` |
| Closing display | `clamp(2.75rem, 1.6rem + 4vw, 4.5rem)` / 600 / −0.035em / 1.03 | `landing-display` |
| Card title | `21px` / 600 / −0.015em / 1.25 | `landing-card-title` |
| Body | `17–20px` / 400 / −0.012em / 1.5 | `landing-lede` |
| Caption / fine print | `14px` / 400 / −0.006em / 1.45 | `landing-caption` |
| Eyebrow / nav | `12px` / 500 / 0.02em | `landing-eyebrow` |

Radii are shared product geometry, not ad-hoc values: `--landing-radius-media` for stages and cards, full-bleed tiles `0`, pills `9999px`. Buttons ≥44px tall.

## Structure rules

The page is one idea per section, separated only by a full-bleed surface change:

| Section | Surface | Rule |
|---|---|---|
| Nav | Frosted pill, fixed | `LandingNav`; browser-aware flat install CTA. |
| Hero | White | Eyebrow `Free. Local. No account.`; headline; one install CTA and one text link. Below it, the live `KtabStage` with a real-running clock. No rating, user count or testimonial badge. |
| Folders | Parchment | One folder, two modes: the `FolderExplorer` switches icon mode and card mode over the live stage wallpaper. Real favicons and real card thumbnails. |
| Wallpapers | Full-bleed scene | Four product scenes; choosing one crossfades the section background. The copy sits on a deliberate dark pool so it stays readable over any scene. |
| Search | Ink | Split: copy on the left, the live `SearchDemo` on the right. Typing filters saved pages; the web row is always last. |
| Save | Parchment | Split reversed: live save popup on the left, copy on the right. Folder choice and the save state are interactive. |
| Privacy | White | Three facts, one line each: no account, stored here, works offline. Hairline above each, no cards. |
| Pricing | Parchment | Three tiers per `PRICING.md`. Free is the only live tier; Plus and Pro are labelled "Coming later" with illustrative prices and a billing note. |
| FAQ | White | Full-width accordions in one column, no two-column grid. Reused from `l1`. |
| Final CTA | Ink | Centred vector symbol, one display line, install CTA, browser list, honesty note about store listings. |
| Footer | Parchment | Centred destination row, legal line and the clipped `kTab` wordmark. Reused from `l1`. |

Remove all card and button shadows, all decorative gradients and all blue CTAs. Alternating surface colour is the only section divider.

## Asset assignment by section

Product imagery is live DOM. Only favicons, card thumbnails and wallpapers are files.

| Section | Asset source |
|---|---|
| Hero stage | `KtabStage` (DOM) + `wallpapers/macos-flow-dark-1920.webp` |
| Folders | `FolderExplorer` (DOM), `apps/*.png`, `thumbs/*.webp`, same stage wallpaper |
| Wallpapers | `wallpapers/product/{violet-curves,tokyo-skyline,matterhorn-at-dusk}.webp` plus the flowing hero scene |
| Search | `SearchDemo` (DOM), `apps/*.png` |
| Save | `SavePopupDemo` (DOM), `apps/apple.png`, blurred `thumbs/apple.webp` |
| Privacy / Pricing / FAQ | Typography and surface only |
| Final CTA | `KtabSymbol` (vector) + `/logos/{chrome,firefox,edge}.svg` |
| Footer | Vector wordmark |

Full paths and dimensions: `ASSET-MANIFEST.md`.

## Provenance and honesty of the imagery

The product surface on this page is not a mock: it is React DOM styled with the extension's own geometry tokens, and it runs — the clock ticks, folders switch, search filters, the popup saves. Site marks are each site's official favicon; card thumbnails are live captures of those sites' homepages, downscaled to 720 wide and never upscaled. The four wallpaper choices come from the extension's wallpaper library and the shared flowing-ribbon art. The two macOS wallpapers are the images João supplied, downscaled from 4480×3088 and 2031×1400 originals to 1440/1920/2560-wide WebP. No external source URL was supplied for them — do not invent one.

No store rating, user count, price or testimonial is implied anywhere. Free is live; Plus and Pro are explicitly planned. The install button opens the repository install instructions because no store listing is live yet.

## Motion

Restrained and functional only. All of it uses the existing vocabulary (`packages/ui/src/lib/motion.ts` / `ease.ts`; `EASE.out = cubic-bezier(0.16, 1, 0.3, 1)`), and every motion component respects `reducedMotion="user"` through `MotionConfig` in `apps/web/src/components/providers.tsx`.

| Location | Motion | Why |
|---|---|---|
| Hero stage | Entrance fade/rise on first paint | Prevents a jarring change; first visit only |
| Folder explorer | Icon/card swap with a short opacity + scale crossfade, 260ms | State indication; occasional |
| Wallpaper picker | Background crossfade, 500ms opacity | Prevents a hard cut when choosing a scene |
| Save popup | Entrance opacity + scale, 420ms | Signals the panel arriving |
| CTAs and cards | `:active { scale(0.95) }`, 160ms | Press feedback |
| FAQ accordion | Height + opacity, 260ms (from `l1`) | State indication |
| Brand symbol | Subtle idle layer animation | Brand moment at the close; reduced-motion safe |

**Deliberately rejected:** nav open/close, search focus animation, card hover parallax, stock-line animation, and any decorative gradient or SVG draw-on that has nothing to explain. The page needs a handful of quiet moments, not more.

## Accessibility reminders

- Focus visible on every interactive element; `prefers-reduced-motion` honoured on every item above.
- Every decorative image and wallpaper uses `alt=""`; interactive controls are real buttons with visible or `aria-label` names and `aria-pressed` state.
- Contrast ≥4.5:1 for body, ≥3:1 for large display text. Muted copy on dark is never below `rgba(255,255,255,0.45)` on a near-black surface.
- 360px wide: one column, no sideways scroll. The stage scales with container query units rather than shrinking type below legibility.
