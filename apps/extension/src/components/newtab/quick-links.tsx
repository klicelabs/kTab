import {
	Carousel,
	type CarouselApi,
	CarouselContent,
	CarouselItem,
} from "@ktab/ui/components/carousel";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@ktab/ui/components/motion/context-menu";
import { Icon } from "@ktab/ui/icons/icon";
import { isBelowBreakpoint } from "@ktab/ui/lib/breakpoints";
import {
	glassDropdownItem,
	glassFocusRing,
	glassMenu,
} from "@ktab/ui/product/glass";
import { useReducedMotion } from "motion/react";
import { Fragment, type ReactNode, useCallback, useState } from "react";
import { useMeasuredWidth } from "../../hooks/use-measured-width";
import {
	type useQuickLinkReorder,
	useQuickLinkReorder as useReorder,
} from "../../hooks/use-quick-link-reorder";
import { hoverEffectParts } from "../../lib/hover-effect";
import { faviconUrl } from "../../lib/url";
import { cn } from "../../lib/utils";
import { useSetupStore } from "../../stores/setup-store";
import type { QuickLink } from "../../types";
import { useAppearance } from "./appearance-provider";
import { DialHoverVeil } from "./dial-hover-veil";
import { ICON_MODE_SURFACE_CLASS, IconModeTile } from "./icon-mode-tile";
import { QuickLinkEditorDialog } from "./quick-link-editor-dialog";

type Reorder = ReturnType<typeof useQuickLinkReorder>;

/**
 * Small launch rail between the hero and bookmark grid. Every item uses the
 * Icon mode tile primitive and the same local context-menu contract as cards.
 *
 * ONE rail, two overflow mechanisms, decided by the rail's own measured width:
 *
 * - Wide: the plain horizontal scroller it has always been. Trackpad wheel,
 *   shift-wheel and the scrollbar all keep working, and nothing about the row
 *   moves or animates differently.
 * - Compact: the same chips inside the shadcn/embla carousel, set free
 *   (`dragFree`, no mandatory snap): a sideways drag scrolls at the finger's
 *   pace and stops where the finger stops, like every native rail on mobile.
 *
 * The reorder gesture is HTML5 drag, which no touch browser fires, so it can
 * never compete with the carousel's pointer drag: on a phone the chips drag
 * the rail, on a desktop they still drag each other.
 */
export function QuickLinks() {
	const { isLiquid, resolvedDark } = useAppearance();
	const quickLinks = useSetupStore((state) => state.settings.quickLinks);
	const openInNewTab = useSetupStore((state) => state.settings.openInNewTab);
	const updateQuickLink = useSetupStore((state) => state.updateQuickLink);
	const removeQuickLink = useSetupStore((state) => state.removeQuickLink);
	const addQuickLink = useSetupStore((state) => state.addQuickLink);
	const [editor, setEditor] = useState<{ link: QuickLink | null } | null>(null);
	const hoverParts = hoverEffectParts(
		useSetupStore((s) => s.settings.hoverEffect),
	);
	const reorder = useReorder("horizontal");
	const [railRef, railWidth] = useMeasuredWidth<HTMLElement>();
	// Until the rail is measured, keep the scroller: it is the layout that
	// never has to be corrected, and the measurement lands before paint.
	const compact = railWidth !== null && isBelowBreakpoint("compact", railWidth);

	if (!quickLinks.enabled) return null;

	function openLink(link: QuickLink) {
		if (openInNewTab) {
			window.open(link.url, "_blank", "noopener,noreferrer");
			return;
		}
		window.location.assign(link.url);
	}

	// Below compact the chips stop being HTML5-draggable: on a phone that
	// attribute is inert anyway (no touch browser fires it), and on a narrow
	// desktop window it would steal the mouse drag the carousel needs. The wide
	// rail keeps the reorder exactly as it always had it.
	const reorderForTier = compact ? null : reorder;
	const chips = quickLinks.items.map((link) => ({
		id: link.id,
		node: (
			<QuickLinkChip
				link={link}
				reorder={reorderForTier}
				openInNewTab={openInNewTab}
				isLiquid={isLiquid}
				resolvedDark={resolvedDark}
				onEdit={() => setEditor({ link })}
				onAdd={() => setEditor({ link: null })}
				onRemove={() => removeQuickLink(link.id)}
				onOpen={() => openLink(link)}
			/>
		),
	}));

	return (
		<>
			<nav
				ref={railRef}
				aria-label="Quick links"
				className="speed-dial-quick-links"
				data-quick-links="true"
			>
				<div className="relative min-w-0 max-w-full">
					{/* The same shared Home hover frame the bookmark grid uses,
					    mounted outside the scroll row so its coordinates stay
					    viewport-true while the rail scrolls. */}
					{hoverParts.selection ? (
						<DialHoverVeil resetKey="quick-links" />
					) : null}
					{compact ? (
						<QuickLinksCarousel chips={chips} />
					) : (
						<div className="scrollbar-hidden flex max-w-full gap-2 overflow-x-auto px-1 py-1.5 sm:gap-2.5">
							{chips.map((chip) => (
								<Fragment key={chip.id}>{chip.node}</Fragment>
							))}
						</div>
					)}
				</div>
				<span className="sr-only" aria-live="polite">
					{reorder.announcement}
				</span>
			</nav>

			<QuickLinkEditorDialog
				open={editor !== null}
				link={editor?.link ?? null}
				isLiquid={isLiquid}
				onOpenChange={(open) => {
					if (!open) setEditor(null);
				}}
				onSave={(changes) => {
					if (editor?.link) updateQuickLink(editor.link.id, changes);
					else addQuickLink(changes);
				}}
			/>
		</>
	);
}

/**
 * The compact rail: free scroll dragged by the finger (`dragFree`, no snap
 * obligation), and every chip still reaches the keyboard. Tab lands on a chip
 * and the rail steps to it, so focus can never sit on a chip that is out of
 * view.
 */
function QuickLinksCarousel({
	chips,
}: {
	chips: { id: string; node: ReactNode }[];
}) {
	const reduceMotion = useReducedMotion();
	const [api, setApi] = useState<CarouselApi>(undefined);
	const revealFocused = useCallback(
		(index: number) => {
			api?.scrollTo(index, Boolean(reduceMotion));
		},
		[api, reduceMotion],
	);

	return (
		<Carousel
			opts={{
				align: "start",
				// Keep the first and last chip flush with the rail's own gutter
				// instead of centering them with dead space on both sides.
				containScroll: "trimSnaps",
				// A carousel in a vertical page must never join the vertical
				// gesture: embla only ever reads the horizontal axis it owns.
				axis: "x",
				// Free scroll: the rail stops where the finger stops instead of
				// snapping to the next chip. `containScroll: "trimSnaps"` above
				// still only trims the end snaps' empty space.
				dragFree: true,
				skipSnaps: true,
			}}
			setApi={setApi}
			className="min-w-0 max-w-full"
		>
			<CarouselContent className="gap-2 px-1 py-1.5">
				{chips.map((chip, index) => (
					<CarouselItem
						key={chip.id}
						onFocusCapture={() => revealFocused(index)}
					>
						{chip.node}
					</CarouselItem>
				))}
			</CarouselContent>
		</Carousel>
	);
}

interface QuickLinkChipProps {
	link: QuickLink;
	/** Null on the compact tier: the finger belongs to the carousel. */
	reorder: Reorder | null;
	openInNewTab: boolean;
	isLiquid: boolean;
	resolvedDark: boolean;
	onOpen: () => void;
	onEdit: () => void;
	onAdd: () => void;
	onRemove: () => void;
}

/** One chip: the tile, its context menu, and the drag contract it inherits. */
function QuickLinkChip({
	link,
	reorder,
	openInNewTab,
	isLiquid,
	resolvedDark,
	onOpen,
	onEdit,
	onAdd,
	onRemove,
}: QuickLinkChipProps) {
	return (
		<ContextMenu>
			<ContextMenuTrigger>
				<a
					{...(reorder?.dragProps(link.id) ?? {})}
					{...(reorder?.dropProps(link.id) ?? {})}
					data-dragging={reorder?.draggingId === link.id ? "true" : undefined}
					data-quick-link-drop={
						reorder?.dropTarget?.id === link.id
							? reorder.dropTarget.position
							: undefined
					}
					data-local-context-menu
					data-hover-tile=""
					href={link.url}
					target={openInNewTab ? "_blank" : "_self"}
					rel={openInNewTab ? "noopener noreferrer" : undefined}
					aria-label={link.label}
					title={link.label}
					data-quick-link-id={link.id}
					className={cn(
						"quick-link-icon dial-cell quick-link-reorder-horizontal",
						ICON_MODE_SURFACE_CLASS,
						glassFocusRing(isLiquid),
					)}
				>
					<IconModeTile
						url={link.url}
						favicon={faviconUrl(link.url)}
						label={link.label}
						showLabel
					/>
				</a>
			</ContextMenuTrigger>

			<ContextMenuContent className={glassMenu(isLiquid, resolvedDark)}>
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					onSelect={onOpen}
				>
					<Icon name="globe" size={14} />
					Open link
				</ContextMenuItem>
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					onSelect={onEdit}
				>
					<Icon name="pencil" size={14} />
					Edit link
				</ContextMenuItem>
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					onSelect={onAdd}
				>
					<Icon name="plus" size={14} />
					Add Quick Link
				</ContextMenuItem>
				<ContextMenuSeparator />
				<ContextMenuItem
					className={glassDropdownItem(isLiquid, resolvedDark, {
						pillOwned: true,
					})}
					tone="destructive"
					onSelect={onRemove}
				>
					<Icon name="trash" size={14} />
					Remove from Quick Links
				</ContextMenuItem>
			</ContextMenuContent>
		</ContextMenu>
	);
}
