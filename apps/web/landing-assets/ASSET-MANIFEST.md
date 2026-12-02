# ASSET-MANIFEST.md

The landing page no longer uses product screenshots. Every product surface — start page, folders, search, save popup — is live DOM built from the same geometry tokens as the extension (`packages/ui/src/styles/ktab-product.css`). Rasters are limited to three jobs: site favicons, card thumbnails and wallpapers.

All paths are relative to `apps/web/public/landing/assets/`.

## Favicons — `apps/`

Official site marks fetched from each site's icon at capture time (Google `s2` favicon service), stored as PNG at the largest size the service returned. Used inside the live stage, the folder explorer, the search results and the save popup. Always decorative: the visible name is text next to the icon, so every use is `alt=""`.

| File | Pixels | Site |
|---|---|---|
| `apple.png` | 64×64 | apple.com |
| `bun.png` | 128×128 | bun.sh |
| `github.png` | 32×32 | github.com |
| `linear.png` | 128×128 | linear.app |
| `notion.png` | 128×128 | notion.so |
| `raycast.png` | 128×128 | raycast.com |
| `react.png` | 128×128 | react.dev |
| `stripe.png` | 128×128 | stripe.com |
| `tailwindcss.png` | 128×128 | tailwindcss.com |
| `vercel.png` | 128×128 | vercel.com |
| `vite.png` | 48×46 | vite.dev |

## Card thumbnails — `thumbs/`

Live headless captures of each homepage, downscaled to 720-wide WebP. They are the card imagery in folder card mode; no thumbnail is upscaled, and none is presented as a full-screen product shot. `scripts/capture-thumbs.mjs` documents the flow (Playwright at 1280×860, then ffmpeg to WebP, quality 88).

| File | Pixels | Site |
|---|---|---|
| `apple.webp` | 720×484 | apple.com/macbook-pro |
| `bun.webp` | 720×484 | bun.sh |
| `github.webp` | 720×484 | github.com |
| `linear.webp` | 720×484 | linear.app |
| `notion.webp` | 720×484 | notion.so |
| `raycast.webp` | 720×484 | raycast.com |
| `react.webp` | 720×484 | react.dev |
| `stripe.webp` | 720×484 | stripe.com |
| `tailwind.webp` | 720×484 | tailwindcss.com |
| `vercel.webp` | 720×484 | vercel.com |
| `vite.webp` | 720×484 | vite.dev |

## Product wallpapers — `wallpapers/product/`

The three product scenes used by the wallpaper picker alongside the flowing
`macos-flow-dark` hero scene. The two photographic scenes are the extension's
bundled wallpaper masters, exported to 1600-wide WebP; `violet-curves` is the
violet ribbon scene from the same art family as the hero wallpaper. Each one is
decorative and always `alt=""`.

| File | Pixels | Scene |
|---|---|---|
| `violet-curves.webp` | 1600×900 | Violet ribbon |
| `tokyo-skyline.webp` | 1600×1066 | Tokyo skyline at night |
| `matterhorn-at-dusk.webp` | 1600×1066 | Matterhorn at dusk |

## Surface wallpapers — `wallpapers/`

Downscaled WebP derivatives of the two images João supplied. Originals: dark `image-4.png` (4480×3088) and light `image-5.png` (2031×1400), received as task attachments. No external source URL was supplied; do not invent one. Use `srcset` with 1440/1920/2560 widths; the 2560 file is the master web size.

| Path | Pixels | Theme | Use | Alt text |
|---|---|---|---|---|
| `wallpapers/macos-flow-dark-1440.webp` | 1440×992 | Dark | `srcset` 1440w | Decorative — `alt=""` |
| `wallpapers/macos-flow-dark-1920.webp` | 1920×1324 | Dark | `srcset` 1920w | Decorative — `alt=""` |
| `wallpapers/macos-flow-dark-2560.webp` | 2560×1764 | Dark | `srcset` 2560w / master | Decorative — `alt=""` |
| `wallpapers/macos-flow-light-1440.webp` | 1440×992 | Light | `srcset` 1440w | Decorative — `alt=""` |
| `wallpapers/macos-flow-light-1920.webp` | 1920×1324 | Light | `srcset` 1920w | Decorative — `alt=""` |
| `wallpapers/macos-flow-light-2560.webp` | 2560×1764 | Light | `srcset` 2560w / master | Decorative — `alt=""` |

## Historical raster captures

The `component-*`, `hero-*`, `dashboard-full-*` files and the `joao/` print set are earlier captures kept in the repository as history. **No current landing page references them.** They remain available if a photographic still is ever needed again, but the v2 page must not regress to raster product screenshots: the product UI is live DOM and stays sharp at every size.

## Reuse notes

- Capture at 2× and never upscale. Card thumbnails are 720 wide because the card is never larger than 360 CSS px.
- Favicons are decorative; the adjacent text carries the name.
- No product, card, button or text shadow is used on the landing; the only soft shadow is the one already inside the product geometry (card thumbnails resting on a surface).
- Do not commit raw attachment originals or scratch captures; only the files listed above belong in the repository.
