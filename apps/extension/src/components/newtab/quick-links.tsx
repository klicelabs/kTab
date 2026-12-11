import {
	Carousel,
	type CarouselApi,
	CarouselContent,
	CarouselItem,
	useCarouselApi,
} from "@ktab/ui/components/carousel";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@ktab/ui/components/motion/context-menu";
import { Icon } from "@ktab/ui/icons/icon";
import {
	glassDropdownItem,
	glassFocusRing,
	glassMenu,
} from "@ktab/ui/product/glass";
import { useReducedMotion } from "motion/react";
import { memo, type ReactNode, useCallback, useEffect, useState } from "react";
import { hoverEffectParts } from "../../lib/hover-effect";
import { faviconUrl } from "../../lib/url";
import { cn } from "../../lib/utils";
import { useSetupStore } from "../../stores/setup-store";
import type { QuickLink } from "../../types";
import { useAppearance } from "./appearance-provider";
import { DialHoverVeil } from "./dial-hover-veil";
import { ICON_MODE_SURFACE_CLASS, IconModeTile } from "./icon-mode-tile";
import { QuickLinkEditorDialog } from "./quick-link-editor-dialog";

/**
 * Small launch rail between the hero and bookmark grid. Every item uses the
 * Icon mode tile primitive and the same local context-menu contract as cards.
 *
 * One mechanism at every width: the shared Embla carousel, set free
 * (`dragFree`, no mandatory snap) so a sideways drag scrolls at the
 * finger's pace and stops where the finger stops. A measured-width tier
 * switch used to remount the rail between a plain scroller and Embla
 * mid-resize; one engine everywhere removes that hitch and the second
 * scroll implementation with it.
 *
 * Embla suppresses native dragstart on its viewport, so in-rail HTML5
 * reorder cannot coexist with it: reordering quick links lives in the
 * Settings list (vertical drag), the rail is purely a launcher + scroller.
 * A chip's long-press menu disables Embla dragging while open, so the
 * finger that opened the menu never scrolls the rail underneath it.
 */
function QuickLinksImpl() {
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
	if (!quickLinks.enabled) return null;

	function openLink(link: QuickLink) {
		if (openInNewTab) {
			window.open(link.url, "_blank", "noopener,noreferrer");
			return;
		}
		window.location.assign(link.url);
	}

	const chips = quickLinks.items.map((link) => ({
		id: link.id,
		node: (
			<QuickLinkChip
				link={link}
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
					<QuickLinksCarousel chips={chips} />
				</div>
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

/** Memoized: pager commits and folder changes must not re-render the rail. */
export const QuickLinks = memo(QuickLinksImpl);

/**
 * The rail at every width: free scroll dragged by the finger (`dragFree`,
 * no snap obligation), and every chip still reaches the keyboard. Tab
 * lands on a chip and the rail steps to it, so focus can never sit on a
 * chip that is out of view.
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
	openInNewTab: boolean;
	isLiquid: boolean;
	resolvedDark: boolean;
	onOpen: () => void;
	onEdit: () => void;
	onAdd: () => void;
	onRemove: () => void;
}

/**
 * One chip: the tile and its context menu. While the menu is open the
 * carousel's drag is disabled — the finger that long-pressed the menu
 * must never scroll the rail underneath it (touch arbitration, see
 * @ktab/ui/lib/touch).
 */
function QuickLinkChip({
	link,
	openInNewTab,
	isLiquid,
	resolvedDark,
	onOpen,
	onEdit,
	onAdd,
	onRemove,
}: QuickLinkChipProps) {
	const emblaApi = useCarouselApi();
	const [menuOpen, setMenuOpen] = useState(false);
	useEffect(() => {
		if (!menuOpen) return;
		// Embla 8 has no public drag lock; pointer lockout on its root is the
		// same guarantee (the menu portal lives outside the carousel, and a
		// press elsewhere still closes the menu via the window listener).
		const root = emblaApi?.rootNode();
		if (!root) return;
		const previous = root.style.pointerEvents;
		root.style.pointerEvents = "none";
		return () => {
			root.style.pointerEvents = previous;
		};
	}, [emblaApi, menuOpen]);
	return (
		<ContextMenu onOpenChange={setMenuOpen}>
			<ContextMenuTrigger>
				<a
					data-local-context-menu
					data-hover-tile=""
					href={link.url}
					target={openInNewTab ? "_blank" : "_self"}
					rel={openInNewTab ? "noopener noreferrer" : undefined}
					aria-label={link.label}
					title={link.label}
					data-quick-link-id={link.id}
					className={cn(
						"quick-link-icon dial-cell",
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
