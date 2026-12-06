# Product UI — componentes visuais compartilhados

Camada **sem estado de produto** dos quatro componentes que a newtab e a landing
devem mostrar exatamente iguais. Todos os dados vêm por props: nada aqui lê
Zustand, `chrome.*`, IndexedDB ou `window.open` por conta própria.

```
packages/ui/src/product/
├── card-tile.tsx          KtabCardTile
├── folder-tile.tsx        KtabFolderTile
├── search-field.tsx       KtabSearchField
├── toolbar-pill.tsx       KtabToolbarPill (+ KtabToolbarOverflow)
├── glass-surface.tsx      KtabGlassSurface (material comum)
├── toolbar-icon-button.tsx
├── glass.ts               tokens de glass/footer/material
├── toolbar-tokens.ts      alturas, raios e glyphs da toolbar
├── card-footer.ts         variante do footer
└── visible-backdrops.ts
```

## Como usar na landing

```tsx
// 1) Uma vez, no CSS global da landing:
@import "@ktab/ui/globals.css";
@import "@ktab/ui/product.css";       // a MESMA folha da extensão

// 2) Componentes
import { KtabCardTile } from "@ktab/ui/product/card-tile";
import { KtabSearchField } from "@ktab/ui/product/search-field";
import { KtabGlassSurface } from "@ktab/ui/product/glass-surface";
```

A landing fornece apenas a **aparência** (tema e intensidade do glass) e os
**dados já resolvidos**. Exemplo:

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
  shortcut="⌘ K"
  icon={<Icon name="search" size={20} />}
  value={query}
  onChange={setQuery}
/>
```

Use `theme="glass" | "flat"` nos tiles; nos componentes que materializam
superfícies (`KtabSearchField`, `KtabToolbarPill`, `KtabGlassSurface`) espalhe o
objeto `appearance`. As duranções/easings vêm de
`@ktab/ui/lib/motion` e `@ktab/ui/lib/ease`; raios vêm de `ktabShape()` — nunca
use `rounded-*` avulso. O cursor padrão é papel da folha de produto (`* { cursor: default }`).

## API

### `KtabCardTile`

| Prop | Tipo | O que faz |
| --- | --- | --- |
| `variant` | `"icon" \| "card"` | Escolhe o tile Home-Screen ou o card com thumb + footer. |
| `title`, `url` | `string` | Texto e destino do `<a>`. |
| `favicon` | `ReactNode` | Ícone **já resolvido** (16px no footer). O componente não busca favicon. |
| `thumb` | `ReactNode` | Mídia **já resolvida** (screenshot/gradiente). |
| `thumbBackground` | `string` | Cor de fundo da caixa de mídia. |
| `footer` / `showFooter` | `ReactNode` / `boolean` | Conteúdo do footer; omitido em icon mode. |
| `footerVariant` | `"fade" \| "glass"` | Default `CARD_FOOTER_VARIANT`. |
| `theme` | `"glass" \| "flat"` | Material do card. |
| `shapeRole` | `KtabShapeName` | Default `card` (squircle). |
| `selected`, `dragging`, `combineActive`, `insertion` | boolean/string | Estados visuais e trilhas de drop. |
| `iconBody` | `ReactNode` | Conteúdo do tile no icon mode. |
| `selectionControl`, `mediaOverlay`, `menuContent` | `ReactNode` | Slots do host (checkbox, feedback, menu de contexto). |
| `linkTarget`, `linkRel`, `ariaLabel`, `titleAttr` | string | Semântica do link. |
| `onOpen`, `onKeyDown`, `dragProps` | callbacks | Comportamento injetado. |

### `KtabFolderTile`

`variant`, `name`, `itemCount`, `previews` (2×2 em card mode), `iconPreviews` +
`iconPreviewCount` (mosaico/icon mode), `theme`, `selected`, `dropActive`,
`refuseGroup`, `editing`, `showOpenAction`, `insertion`, `tileSurface`,
`selectionControl`, `nameControl`, `openControl`, `iconWrapper`, `menuContent`.

### `KtabSearchField`

`mode` (`collapsed`/`expanded`), `value`, `onChange`, `placeholder`, `icon`,
`shortcut`, `expanded` (aria), `badge`, `dismiss` (limpar/fechar),
`send` (ação primária, o avião de papel), `hidden`,
`fieldWrapper` (para o `BorderBeam`), `launcherRef`, `inputRef`, `inputProps`
(aria-*) e o objeto de aparência. O campo é só a casca visual: ícones do motor,
resultados, scopes e navegação ficam no host.

### `KtabToolbarPill`

`folders` (cada item com `id`, `name`, `active`, `selected`, `insertion`,
`nestActive`, `blocked`, `editing`, `renameControl`, `wrap`, handlers de drag),
`activeId`, `overflow` (ver abaixo), `navigationDirection`
(`"forward" | "back"`), `showAddButton`, `onAddRoot`, `onSelectFolder`,
`onToggleSelect`, `barRef`, `barHandlers` e aparência.

`overflow` contém `folders` ocultas, `activeId`, `onSelectFolder`, `onAddFolder`,
`onRowDragOver`, `onRowDrop`, `editingId`, `renameControl`. O dropdown "⋯"
mantém a mesma altura/raio dos outros controles e o campo de criação no lugar.

## Regra de ouro

A extensão continua sendo a dona da **lógica** (stores, DnD, menus, resolução de
ícones). A landing reutiliza a **geometria**: se um valor de padding/altura
mudar, muda aqui e muda nos dois lugares. Não crie um "equivalente" na landing.

A prova de paridade está em `docs/perf/product-parity.md`: 12 variantes
(3 tiers de canto × light/dark × card/icon), 2 viewports e 3 estados, com
zero diferença mediana em border-radius, corner-shape, background,
backdrop-filter, padding, gap e altura.
