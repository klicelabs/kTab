# ASSET-MANIFEST.md

All paths are relative to `apps/web/public/landing/assets/`. Every product screenshot exists as both `.png` (lossless source) and `.webp` (quality 88) with identical pixel dimensions. Use WebP by default and the PNG as the fallback source. Wallpapers are WebP only.

**Capture provenance:** real MV3 build `apps/extension/.output/chrome-mv3` v1.3.5, loaded in a clean Brave test profile (separate from João's browser) at 1440×900 and 1440×1250. The prints under `joao/` were supplied as finished product stills and are used as-is.

## Product screenshots

| Path | Pixels | Theme | Section | Suggested alt text |
|---|---|---|---|---|
| `hero-light.png` / `.webp` | 1440×900 | Light wallpaper | Hero, alternating light tile | "The kTab start page with a light macOS wallpaper, folders, a search field, widgets and real page cards." |
| `hero-dark.png` / `.webp` | 1440×900 | Dark wallpaper | Hero, dark tile, carousel panel 1 | "The kTab start page with a dark macOS wallpaper, folders, a frosted search field, widgets and real page cards." |
| `dashboard-full-dark.png` / `.webp` | 1440×1250 | Dark wallpaper | Hero main screenshot | "The full kTab dashboard: Home, Work and Reading folders, a clock, search, music and market widgets, and six real page cards." |
| `component-folders-nested-dark.png` / `.webp` | 1440×900 | Dark | Your day / carousel panel 2 | "The Work folder open on the kTab dashboard, showing the nested Design folder." |
| `component-folders-nested-crop-dark.png` / `.webp` | 780×500 | Dark | `A better place to begin.` card 1 | "A nested Design folder tile inside the Work folder on kTab." |
| `component-search-dark.png` / `.webp` | 618×57 | Dark | `A better place to begin.` card 2, carousel panel 4 | "The frosted kTab search field over a dark macOS wallpaper." |
| `component-search-light.png` / `.webp` | 618×57 | Light | Optional light surface | "The frosted kTab search field over a light macOS wallpaper." |
| `component-widgets-dark.png` / `.webp` | 790×200 | Dark | `A better place to begin.` card 3, carousel panel 5 | "kTab widgets: music playback and a market watch list with sparkline charts." |
| `component-clock-dark.png` / `.webp` | 360×220 | Dark | Your day / detail crop | "The large kTab clock and date over a dark macOS wallpaper." |
| `component-app-icons-dark.png` / `.webp` | 700×110 | Dark | Your day / detail crop | "App icons for Google, YouTube, Gmail, GitHub, ChatGPT, Wikipedia, Spotify and Reddit on the kTab start page." |
| `component-cards-dark.png` / `.webp` | 1100×230 | Dark | Your day / carousel panel 3 | "Six kTab cards showing real captures of Apple, GitHub, Figma, Notion, YouTube and Spotify." |
| `component-settings-dark.png` / `.webp` | 1440×900 | Dark | Your day / carousel panel 6 | "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search, Bookmarks and Advanced panes." |
| `component-folder-menu-dark.png` / `.webp` | 1440×900 | Dark | Supporting evidence | "The folder context menu on kTab with New folder, New subfolder, Rename, Select, Move to and Delete." |
| `component-popup-save-dark.png` / `.webp` | 420×620 | Dark | Carousel panel 7 | "The kTab save popup: new folder and save, with a page preview and a folder picker." |
| `component-toolbar-dark.png` / `.webp` | 460×62 | Dark | Supporting evidence | "The kTab folder toolbar with Home, Work, Reading and a new-folder control." |
| `component-toolbar-light.png` / `.webp` | 460×62 | Light | Supporting evidence | "The kTab folder toolbar over a light macOS wallpaper." |

## Print set — `joao/`

The current landing uses these PNG prints directly. Each entry lists its pixel size and where it appears.

| Path | Pixels | Use | Alt text |
|---|---|---|---|
| `joao/main-page-w-glass.png` | 1894×883 | Hero mockup | "The kTab start page with a large clock, search field, app icons, glass widgets and real page cards over a dark wallpaper." |
| `joao/main-page.png` | 1891×877 | Resource grid, carousel panel 1 | "The kTab start page with a dark wallpaper, app icons, widgets and page cards." |
| `joao/switch-tabs.png` | 1887×865 | Resource grid | "The kTab folder bar with Home, Work and Reading spaces and a new-folder control." |
| `joao/cards-strip.png` | 1530×153 | Resource grid, carousel panel 3 | "A row of kTab page cards showing live captures of saved websites." |
| `joao/clock-search.png` | 770×270 | Carousel panel 4 | "The kTab clock above a frosted search field with a saved page suggestion." |
| `joao/settings-panel.png` | 1889×878 | Resource grid, carousel panel 6 | "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search and Bookmarks panes." |
| `joao/subfolders.png` | 436×192 | Resource grid, carousel panel 2 | "Nested kTab folders with their saved page cards inside." |
| `joao/save-website.png` | 583×468 | Resource grid, carousel panel 7 | "The kTab save panel over a website, with a folder picker and a Save page button." |
| `joao/icons-subfolders.png` | 286×141 | `A better place to begin.` card 1 | "Two kTab folders with their app icons, one nested inside the other." |
| `joao/tab-to-search.png` | 733×218 | `A better place to begin.` card 2 | "The kTab search field with a saved page selected and a web suggestion below." |
| `joao/widgets.png` | 787×217 | `A better place to begin.` card 3, carousel panel 5 | "kTab widgets showing weather, music playback, market quotes and a habit grid." |
| `joao/main-with-icons.png` | 1901×941 | Reserved print, not yet placed | "The kTab start page with the folder bar, app icons, widgets and page cards." |
| `joao/ktab-symbol.png` | 372×318 | Reserved brand mark | Decorative — brand mark |
| `joao/ktab-symbol.svg` | vector | Reserved brand mark | Decorative — brand mark |
| `joao/ktab-logo.svg` | vector | Reserved lockup | Decorative — brand lockup |

## Wallpapers

Downscaled WebP derivatives of the two images João supplied. Originals: dark `image-4.png` (4480×3088) and light `image-5.png` (2031×1400), received as task attachments. No external source URL was supplied; do not invent one. Use `srcset` with 1440/1920/2560 widths; the 2560 file is the master web size.

| Path | Pixels | Theme | Use | Alt text |
|---|---|---|---|---|
| `wallpapers/macos-flow-dark-1440.webp` | 1440×992 | Dark | `srcset` 1440w | Decorative — `alt=""` |
| `wallpapers/macos-flow-dark-1920.webp` | 1920×1324 | Dark | `srcset` 1920w | Decorative — `alt=""` |
| `wallpapers/macos-flow-dark-2560.webp` | 2560×1764 | Dark | `srcset` 2560w / master | Decorative — `alt=""` |
| `wallpapers/macos-flow-light-1440.webp` | 1440×992 | Light | `srcset` 1440w | Decorative — `alt=""` |
| `wallpapers/macos-flow-light-1920.webp` | 1920×1324 | Light | `srcset` 1920w | Decorative — `alt=""` |
| `wallpapers/macos-flow-light-2560.webp` | 2560×1764 | Light | `srcset` 2560w / master | Decorative — `alt=""` |

## Reuse notes

- The landing's current surfaces use the `joao/` prints. The older `component-*`, `hero-*` and `dashboard-*` files are kept as historical captures and are not referenced by the current pages.
- Never stretch a 618×57 search crop into a hero; it is a component tile.
- No product, card, button or text shadow is used on the landing; the frame border around the hero mockup is the only framing device.
- Do not commit the temp capture scripts or the raw attachment originals; only the files listed above are in the repository.
