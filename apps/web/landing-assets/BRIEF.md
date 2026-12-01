# Handoff brief — Landing Page Designer

## HARD BAR: APPLE LEVEL

The target quality is **apple.com/br/iphone-duo** — a museum-gallery page where photography/product carries the page and UI chrome recedes. This is non-negotiable for both agents.

Concretely:

- **One accent colour only.** For kTab that accent is neutral ink (near-black on light, near-white on dark) — never a second brand hue, never blue CTAs.
- **Huge deliberate whitespace** — 80px section rhythm, 64px of air above a headline, product imagery never closer than 40px to text.
- **Full-bleed alternating light/dark surfaces.** The colour change is the section divider; no borders or gradients used as dividers.
- **Body copy 17px**, display headlines tight/negative tracking, weight **600, not 700**.
- **No decorative gradients. No shadows on cards, buttons or text.** The single soft shadow is reserved for product imagery resting on a surface.
- **Tiny neutral pill CTAs**, flat, with a `scale(0.95)` press. No blue, no drop shadows.
- **Responsive `srcset`** for every photographic asset.
- **Reduced motion respected** — gentler, not a hard cut.
- **Keep kTab's current font (Inter).** Do not switch to SF Pro. Inter 600 with tight tracking is the substitute.

Study `https://www.apple.com/br/iphone-duo/` for its scroll-driven, sticky-caption, horizontal-panel storytelling. Full token analysis: `https://getdesign.md/apple/design-md`. The five images João sent are the visual references: iPhone Duo treatment, minimalist macOS wallpapers, accordion width and card treatments.

## Scope of this package

This is the **raw material package**, not implementation. The Asset & Brand Lead owns assets, real product screenshots, copy and brand direction. The Landing Page Designer owns `.tsx`/`.css` in `apps/web/src`. No component code was changed here.

- `COPY.md` — final English copy for every section, including FAQ and footer.
- `BRAND.md` — the Apple bar, structure rules, section-by-section asset assignments and motion proposals.
- `PRICING.md` — honest Free / Plus / Pro tier definition.
- `ASSET-MANIFEST.md` — every asset path, pixel size, theme, section and suggested alt text.
- `public/landing/assets/` — the images themselves. Real captures from the built MV3 extension, not mockups.

## Product truth (do not invent)

Local-first MV3 extension. No account, no sync, no billing, no AI today. Cards, nested folders, search, wallpapers, bookmark import and customization are shipped. Cross-device sync, cloud backup, bento widgets, AI organization and semantic search are **planned**, labelled "Coming soon" everywhere. Never imply a store rating, price, testimonial or user count exists.

## Banned words

Never ship: speed dial, bookmark manager, tile, shortcut, tab, collection, group, theme, layout, configuration, supercharge. No invented numbers, ratings or testimonials.
