# Product UI — shared visual components

The **product-state-free** layer of the four components the newtab and the
landing page must render identically. Every piece of data arrives through props:
nothing here reads Zustand, `chrome.*`, IndexedDB or `window.open` on its own.

```
packages/ui/src/product/
├── card-tile.tsx          KtabCardTile
├── folder-tile.tsx        KtabFolderTile
├── search-field.tsx       KtabSearchField
├── toolbar-pill.tsx       KtabToolbarPill (+ KtabToolbarOverflow)
├── glass-surface.tsx      KtabGlassSurface (shared material)
├── glass-scene.tsx        KtabGlassScene (lib GlassScene provider + bridge)
├── liquid-components.ts   re-export of adopted @moerat/liquid-glass components
├── toolbar-icon-button.tsx
├── glass.ts               glass/footer/material tokens
├── toolbar-tokens.ts      toolbar heights, radii and glyphs
├── card-footer.ts         footer variant
└── visible-backdrops.ts
```

## Using it on the landing page

```tsx
// 1) Once, in the landing page's global CSS:
@import "@ktab/ui/globals.css";
@import "@ktab/ui/product.css";       // the SAME sheet the extension uses

// 2) Components
import { KtabCardTile } from "@ktab/ui/product/card-tile";
import { KtabSearchField } from "@ktab/ui/product/search-field";
import { KtabGlassSurface } from "@ktab/ui/product/glass-surface";
```

The landing page supplies only the **appearance** (resolved Light/Dark, Glass/Flat,
corner scale) and **already resolved data**. Example:

```tsx
const appearance = {
  isLiquid: theme === "glass",
  resolvedDark: dark,
  prefersContrastMore: false,
  cornerScale: "soft" as const, // "discreet" | "soft" | "rounded"
};

<KtabCardTile
  variant="card"                 // "icon" | "card"
  title="GitHub"
  url="https://github.com"
  favicon={<img src={icon} alt="" className="favicon h-4 w-4 shrink-0 rounded-full" />}
  thumb={<img src={screenshot} alt="" className="thumb-media absolute inset-0 size-full object-cover" />}
  theme={appearance.isLiquid ? "glass" : "flat"}
  showFooter
/>

<KtabSearchField
  {...appearance}
  mode="collapsed"               // "collapsed" | "expanded"
  placeholder="Search saved pages or the web"
  icon={<Icon name="search" size={20} />}
  value={query}
  onChange={setQuery}
/>
```

Use `theme="glass" | "flat"` on the tiles; on the components that materialise a
surface (`KtabSearchField`, `KtabToolbarPill`, `KtabGlassSurface`) spread the
`appearance` object. Durations and easings come from `@ktab/ui/lib/motion` and
`@ktab/ui/lib/ease`; radii come from `ktabShape()` — never use a bare
`rounded-*`. The default cursor is the product sheet's job
(`* { cursor: default }`).

## API

### `KtabCardTile`

| Prop | Type | What it does |
| --- | --- | --- |
| `variant` | `"icon" \| "card"` | Picks the Home-Screen tile or the card with thumb + footer. |
| `title`, `url` | `string` | Text and target of the `<a>`. |
| `favicon` | `ReactNode` | **Already resolved** icon (16px in the footer). The component never fetches a favicon. |
| `thumb` | `ReactNode` | **Already resolved** media (screenshot/gradient). |
| `thumbBackground` | `string` | Background colour of the media box. |
| `footer` / `showFooter` | `ReactNode` / `boolean` | Footer content; omitted in icon mode. |
| `footerVariant` | `"fade" \| "glass"` | Defaults to `CARD_FOOTER_VARIANT`. |
| `theme` | `"glass" \| "flat"` | Card material. |
| `shapeRole` | `KtabShapeName` | Defaults to `card` (squircle). |
| `selected`, `dragging`, `combineActive`, `insertion` | boolean/string | Visual states and drop tracks. |
| `iconBody` | `ReactNode` | Tile content in icon mode. |
| `selectionControl`, `mediaOverlay`, `menuContent` | `ReactNode` | Host slots (checkbox, feedback, context menu). |
| `linkTarget`, `linkRel`, `ariaLabel`, `titleAttr` | string | Link semantics. |
| `onOpen`, `onKeyDown`, `dragProps` | callbacks | Injected behaviour. |

### `KtabFolderTile`

`variant`, `name`, `itemCount`, `previews` (2×2 in card mode), `iconPreviews` +
`iconPreviewCount` (mosaic/icon mode), `theme`, `selected`, `dropActive`,
`refuseGroup`, `editing`, `showOpenAction`, `insertion`, `tileSurface`,
`selectionControl`, `nameControl`, `openControl`, `iconWrapper`, `menuContent`.

### `KtabSearchField`

`mode` (`collapsed`/`expanded`), `value`, `onChange`, `placeholder`, `icon`,
`expanded` (aria), `badge`, `dismiss` (clear/close), `send` (primary action, the
circular up-arrow composer button), `hidden`, `fieldWrapper` (optional
`BorderBeam`), `launcherRef`,
`inputRef`, `inputProps` (aria-*) and the appearance object. The field is only the
visual shell: engine icons, results, scopes and navigation belong to the host.

### `KtabToolbarPill`

`folders` (each item with `id`, `name`, `active`, `selected`, `insertion`,
`nestActive`, `blocked`, `editing`, `renameControl`, `wrap`, drag handlers),
`activeId`, `overflow` (below), `navigationDirection` (`"forward" | "back"`),
`showAddButton`, `onAddRoot`, `onSelectFolder`, `onToggleSelect`, `barRef`,
`barHandlers` and appearance.

`overflow` carries the hidden `folders`, `activeId`, `onSelectFolder`,
`onAddFolder`, `onRowDragOver`, `onRowDrop`, `editingId` and `renameControl`. The
"⋯" dropdown keeps the same height and radius as the other controls, and the
create field stays in place.

## Golden rule

The extension keeps owning the **logic** (stores, DnD, menus, icon resolution).
The landing page reuses the **geometry**: if a padding or height value changes, it
changes here and therefore in both places. Never create a "matching" copy on the
landing page.

The parity proof lives in `docs/perf/product-parity.md`: 12 variants (3 corner
tiers × light/dark × card/icon), 2 viewports and 3 states, with zero median
difference in border-radius, corner-shape, background, backdrop-filter, padding,
gap and height.
