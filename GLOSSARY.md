# Glossary

The product's vocabulary. One term, one meaning. When two words describe the same
thing, the one recorded here wins and the other is renamed at the source.

Rules for this file: no implementation detail, no file paths, no pending questions,
no specs. Decisions live in `docs/DECISIONS.md`. A term enters here the moment its
meaning is settled, not in batches.

## Content model

**Setup** — the user's whole configuration: folders, cards, settings and their order.
The thing a reset clears and an import replaces.

**Card** — one saved bookmark: a URL, a title and what the surface shows for it.

**Folder** — a named container of cards and subfolders. A folder can hold folders.

**Top folder** — a folder with no parent. It owns a slot in the folder tabs.

**Subfolder** — a folder whose parent is another folder. It is not a top folder and
does not get a tab of its own.

**Item order** — the single ordering of mixed content inside a container. Folders and
cards share it, so a folder is a position in the list, never a separate layer.

**Active folder** — the container being viewed right now. It is part of the persisted
setup, not of a view's local state.

## Surfaces

**Dashboard** — the default new tab: toolbar, folder tabs, widgets and the content grid.

**Toolbar** — the persistent top bar. It carries search, actions and Settings. It is
not the folder tabs.

**Folder tabs** — the strip of top folders under the toolbar. It navigates between top
folders; it is not a breadcrumb and does not show subfolders.

**Widgets** — the clock, greeting and weather blocks. They are dashboard furniture, not
content and not cards.

**Quick Links** — the small-link rail. Not cards: they are not organised in folders and
are not part of the content model.

**Launchpad** — the launcher: the content model shown the way macOS shows apps, over a
blurred backdrop, with a search field on top and page indicators at the bottom. It is a
way of presenting the setup, never a second copy of it.

**Spotlight** — the single search bar surface. Out of scope: the launcher is the
Launchpad only.

## Launchpad modes

**Presentation** — how much space the Launchpad takes: **fullscreen** (the whole tab
over the wallpaper) or **window** (a floating panel with the same header and footer).

**Browsing style** — how the grid moves: **paged** (one page per row-set, horizontal)
or **scroll** (continuous vertical). Page indicators exist only because of *paged*.

**Icon grid** — the rows × columns of one paged launchpad page. It belongs to *paged*;
*scroll* has no page to size.

**Display mode** — whether launcher content is drawn as icons or as cards. Same meaning
as the dashboard's own layout choice; the Launchpad does not invent a second one.

## Dashboard grid

**Card Mode** — content drawn as tiles with a thumbnail and a footer title.

**Icon Mode** — content drawn as a large square icon with a label under it.

**Layout** — which of the two modes the dashboard grid uses. A dashboard setting; not a
Launchpad setting and not a folder setting.

## Media

**Thumbnail** — the screenshot a card shows in Card Mode. The canonical word; the UI copy
says *preview* in places, and that is the same thing, not a second concept.

**Capture** — the act of producing a thumbnail for a card from the live page.

**Icon** — the launcher artwork a tile shows: the site's own app icon, a brand mark or a
letter mark. An icon is not a thumbnail and is not a favicon by default.

**Treatment** — whether an icon's artwork paints edge-to-edge (**full**) or sits centred
on the tile face (**glyph**). Decided from the artwork's own pixels.

**Resolved icon** — the verdict for a domain's icon. Reaching that verdict is *icon
resolution*; the result is what every tile of that domain draws.

## Geometry

**Shape role** — a named corner geometry (tile, card, thumbnail, sheet…) shared by every
surface of that kind. A radius is never picked per component.

**Squircle** — the corner shape product surfaces use, with a paired circular fallback for
engines that cannot render it.

## Interaction

**Enter (a folder)** — make the folder the *active folder*. The folder tabs stay on top
folders; the grid now shows the folder's content.

**Expand (a folder)** — open the folder's content over the current surface, blurred
behind and titled above, without changing the active folder. *Expand* is not *enter*.

**Ungroup (a folder)** — move a folder's items into its parent's content and stop being a
folder. *Ungroup* deletes the container, not the content.

**Selection** — the set of items marked for a batch action. Session-only: it never
survives a reload and is not part of the setup.

## Cross-cutting

**First paint** — what the user sees before storage has been read back. Anything shown
there is a preview of the stored truth, never a second source of it.

**Derived state** — anything computable from the setup. It is computed where it is shown,
never stored beside the setup that owns it.
