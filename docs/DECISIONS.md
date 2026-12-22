# Decisions (pending only)

Locked context: local-first MV3, no accounts/billing/sync. The Pexels wallpaper feature is the only backend exception and uses Cloudflare Workers + D1 for its public proxy/cache; this does not decide the backend for Pro. Supabase (Postgres + Drizzle) is scaffolded, unused. Past verdicts live in `perf/diagnosis.md` §8.

### D1 — Backend for Pro
**Status:** pending
**Question:** Where do sync, accounts, and Pro entitlements live?
**Options:** Supabase (scaffolded) / Cloudflare (Workers + D1 + R2) / `apps/web` self-hosted Next.
**Recommendation:** Supabase — schema/orm direction already set, Realtime fits cross-tab sync evolution. Decide before any Pro surface.

### D2 — AI: BYOK vs hosted
**Status:** pending
**Question:** Who pays for and holds AI keys?
**Options:** BYOK (user key, zero marginal cost, privacy-aligned) / hosted proxy (frictionless, billed).
**Recommendation:** BYOK first — matches "cloud optional" and zero-cost local posture; hosted only if a killer AI moment demands it.

### D3 — Billing
**Status:** pending
**Question:** Merchant of record?
**Options:** Polar / Lemon Squeezy / Stripe / license key.
**Recommendation:** Polar or Lemon Squeezy (MoR, not raw Stripe) — minimal tax/VAT surface for a solo/small team. No choice needed until I1.

### D4 — Bundle budget
**Status:** pending
**Question:** Numeric JS limit for the newtab chunk?
**Options:** 350 KB / 500 KB / no cap with long-task budget instead.
**Recommendation:** Cap by long task, not bytes: cold-load dominant task ≤200 ms on reference hardware; measure per release with `bench-cold-load.mjs`. Bytes follow.

### D5 — i18n: implement or EN-only launch
**Status:** pending
**Question:** Ship other locales at launch?
**Options:** EN-only / full i18n infra now.
**Recommendation:** EN-only launch — manifest declares `default_locale: en` but no `_locales/` exists; adding locales is pure cost pre-launch. Revisit with first non-EN user evidence.

### D7 — Ready-made component order: beUI first, shadcn as fallback (decided — recorded on `feat/backlog-quickwins-2`)
**Status:** decided
- **Order: beUI → shadcn/ui → Base UI.** When a ready-made component is needed, beUI comes first; shadcn/ui is the fallback for what beUI does not cover (e.g. carousel) and remains the distribution format (CLI + registry). Base UI stays the primitive underneath both.
- **Consequence:** before adding a component, check the beUI catalogue before pulling the shadcn one — reaching for shadcn by habit duplicates motion and behavior beUI already ships at product level.
- **No-motion exception:** purely structural components (input, label, separator) can come straight from shadcn/Base UI without passing through beUI.
- **Everything lands in `@ktab/ui`** adapted to the shared tokens, squircle geometry, named motion values and the cursor rule — never imported raw into `apps/extension`.
- **One `components.json`.** It lives in `packages/ui` and carries both registries (`@beui` and `@glasscn`); the previous split (`@beui` in packages/ui, `@glasscn` in apps/extension) broke `shadcn add` depending on where it ran.

### D6 — Icon system verdicts (decided — recorded on `feat/premium-icon-system`)
**Status:** decided; mechanics in ARCHITECTURE.md "Icon resolution"
- **The site's own app icon wins.** Order: site app icon (apple-touch / manifest "any") → brand art (SVGL) → site mark → provider → letter. A launcher's job is to look like the home screen, and the home screen uses the site's own app tile; SVGL's vector mark is the fallback for brands that ship no app icon, not the flagship.
- **Manifest intent is respected.** `purpose:"monochrome"` is an alpha mask (the spec discards the colour) and is never rendered; `purpose:"maskable"` is padded artwork and ranks below an `"any"` icon. YouTube declares a 512px monochrome logo — showing it was the difference between "app icon" and "small white glyph".
- **Treatment comes from pixels.** Only decoded assets decide `full` (edge-to-edge) vs `glyph` (centered mark): ≥96px AND an opaque edge ring. Names and declared sizes are hints, not verdicts.
- **Neutral faces.** Per-URL gradient tiles are gone: the face is white/grey (light) or graphite (dark). Random colours fought the artwork and made the grid look like stickers.
- **A closed folder is one icon.** 3×3 mini icons inside an icon-sized squircle (iOS), `+N` badge for the rest; the folder no longer spans two cells and inflates the grid.
- **Glass tile = house material.** The pane is the shared `GlassSurface` with a new `tile` role (discreet, intensity-parametric), not a private CSS recipe; it wraps icon + label for app tiles AND folders, and the Quick Links rail stays glass-free.
- **Corner geometry is a ratio of the tile size** (`--icon-radius-ratio`, 0.22/0.30/0.38 per tier) with a paired circular fallback (≈0.6×) for Gecko — the same pairing contract as the `--shape-*` roles, so icons follow the appearance preference instead of a fixed number.
- **Glass tile default off, Icon Mode only.** Blur across the whole grid costs battery/perf on shared hardware and muddies transparent wallpapers; opt-in keeps Card Mode thumbnails unmolested and the Quick Links rail glass-free.
- **Metadata-only icon cache; byte/IDB caching deferred.** URLs + treatment travel in `chrome.storage.local` (≤600 entries, TTL 14/3 d); bytes ride the browser HTTP cache. An IDB byte store is the follow-up only if cold re-fetch proves wasteful.
- **Chromium `_favicon/` deferred.** The internal page-icon API needs a manifest permission + per-browser builds and serves ≤32px rasters (below the quality bar). `favicon.html` route revisit possible next iteration.
- **Google S2 excluded from the resolver; DDG ip3 is the sole provider.** S2 answers 200 with a generic mark for any domain → unverifiable misses would poison negative caching. S2 stays as the first-paint baseline only.
- **og:image out of the probe.** Social banners are non-square; manifest/apple-touch already cover proper square art.
- **Probe scope note.** Cross-origin HTML/manifest fetches ride the install-time `http/https` host permissions (Chrome grants them at install; Firefox 127+ shows and grants them in the install prompt). Scheme targets are pre-filtered (`isAbsoluteHttpUrl`), so no escalation beyond existing grants is required. Re-evaluate only if private-network icon sources (self-hosted Dashmarks/Homarr-style pages on localhost) become a supported story.

### D8 — Where the domain model lives: one glossary, decisions stay here (decided)
**Status:** decided
- **One glossary, at the repo root.** `GLOSSARY.md` holds the product's vocabulary and nothing else — no file paths, no specs, no pending questions. kTab is a single bounded context, so there is no `GLOSSARY-MAP.md` and no per-area glossary.
- **No `docs/adr/`.** Decisions keep living in this file, with `D<n>` numbering, a `Status:` line and the bullets under the heading. A second decision log would give the same decision two owners, which the repo rules forbid.
- **The skill's ADR bar still applies, to what gets recorded — not to where.** Hard to reverse, surprising without context, and the result of a real trade-off; if one is missing, nothing is recorded.
- **Consequence:** when a term and the code disagree, the glossary is corrected in the same change that fixes the code, and the term is renamed at the source rather than aliased.

### D9 — Launchpad: presentation × browsing, dashboard underneath (decided — recorded on `feat/launchpad-modes`)
**Status:** decided
- **Reference behavior is the macOS Launchpad, in both presentations.** Full screen fills the tab over the blurred wallpaper with the search pill top-center and page dots below; Window floats a glass panel over the desktop/newtab with the search pill above the panel, category tabs on top of the panel (our root folders), and a scrollable grid inside. Joao's own macOS screenshots (22/12/2026) are the visual bar; they stay outside the product as design reference only.
- **Presentation and browsing are independent axes** (GLOSSARY "Launchpad modes"): *fullscreen/window* × *paged/scroll*. Paged is a horizontal embla carousel (one icon-grid page per slide, dots from the selected snap); scroll is continuous vertical overflow of the same grid. Page indicators exist only because of paged. The icon grid (rows × cols) sizes a page and belongs to paged alone.
- **The dashboard stays mounted underneath.** Launchpad mode (`launcherMode: "launchpad"`) presents the surface over the normal newtab; Esc/backdrop dismissal always lands back on the dashboard, and nothing about the setup is copied — tiles are the dashboard's own cards/folders with the same open, selection and folder enter-vs-expand behavior. Drag-reorder tiles live on the dashboard grid (and are absent from the expanded-folder peek tiles too): a paged carousel and a tile drag cannot share one pointer travel.
- **Toolbar in Launchpad:** back/forward and the folder navbar leave; only Settings survives (top-right cluster), in both presentations. The ellipsis menu carries Open Settings, Sort by (manual / name / folders-first), Display mode (inherits `dialLayout`), plus quick presentation/browsing toggles. "Most used" sort is deferred: the product records no usage signal to rank by, and inventing one is a separate decision.
- **Out of scope:** Spotlight (the single search-bar surface), clipboard history, and iPhone Mirroring — none of these become Launchpad concerns.
- **Perf:** full screen adds no backdrop-filter capture (it rides the wallpaper blur the newtab already paints, under a plain dim veil); window mode bounds its glass blur to the panel. The grid itself never takes per-tile glass.
