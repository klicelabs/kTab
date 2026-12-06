import type {
	DragEvent,
	KeyboardEvent as ReactKeyboardEvent,
	MouseEvent as ReactMouseEvent,
	ReactNode,
} from "react";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuTrigger,
} from "../components/motion/context-menu";
import { type KtabShapeName, ktabShape } from "../lib/shapes";
import { cn } from "../lib/utils";
import {
	CARD_FOOTER_VARIANT,
	type CardFooterVariant,
	cardFooterMaterial,
} from "./card-footer";
import { glassCardMaterial, glassDropRing, glassFocusRing } from "./glass";

/**
 * The icon-mode silhouette. Shared because Bookmark cards, folder cards and
 * Quick Links all use the same Home-Screen tile; only the inner content varies.
 */
export const ICON_MODE_SURFACE_CLASS =
	"dial-card squircle group relative isolate flex h-full w-full cursor-default select-none flex-col overflow-visible rounded-none p-0 transition-[transform,box-shadow,opacity] duration-150 [--squircle-r:10px] dial-icon-item icon-mode-surface";

export interface KtabCardTileProps {
	/** Card mode uses the thumbnail + footer; icon mode hosts an icon tile. */
	variant: "icon" | "card";
	title: string;
	url: string;
	/** Already-resolved favicon node — the tile never fetches or resolves icons. */
	favicon?: ReactNode;
	/** Already-resolved media node (screenshot, gradient fallback, feedback). */
	thumb?: ReactNode;
	/** Background behind the media when no screenshot has loaded. */
	thumbBackground?: string;
	/** Replaces the default footer content (used while renaming). */
	footer?: ReactNode;
	showFooter?: boolean;
	footerVariant?: CardFooterVariant;
	/** Glass = Liquid material, flat = classic surface. */
	theme: "glass" | "flat";
	shapeRole?: KtabShapeName;
	selected?: boolean;
	dragging?: boolean;
	combineActive?: boolean;
	insertion?: "before" | "after" | null;
	/** `active:scale-[0.97]` — card mode only in the extension. */
	activeScale?: boolean;
	className?: string;
	/** The icon-mode body (the shared IconModeTile in the extension). */
	iconBody?: ReactNode;
	/** Selection checkbox, rendered as the first sibling of the link. */
	selectionControl?: ReactNode;
	/** Refresh feedback layered over the media. */
	mediaOverlay?: ReactNode;
	/** Context-menu content from the host; the tile owns the trigger/surface. */
	menuContent?: ReactNode;
	linkTarget?: string;
	linkRel?: string;
	ariaLabel?: string;
	titleAttr?: string;
	draggable?: boolean;
	onOpen?: (event: ReactMouseEvent<HTMLAnchorElement>) => void;
	onKeyDown?: (event: ReactKeyboardEvent<HTMLAnchorElement>) => void;
	dragProps?: {
		onDragStart?: (event: DragEvent<HTMLAnchorElement>) => void;
		onDragEnd?: (event: DragEvent<HTMLAnchorElement>) => void;
		onDragOver?: (event: DragEvent<HTMLAnchorElement>) => void;
		onDragLeave?: (event: DragEvent<HTMLAnchorElement>) => void;
		onDrop?: (event: DragEvent<HTMLAnchorElement>) => void;
	};
	/** Mirrors the host's busy state on the media box. */
	refreshing?: boolean;
	decoding?: boolean;
}

/**
 * The visual shell of a speed-dial bookmark card.
 *
 * Pure: no stores, no chrome.*, no IndexedDB. Every product decision (title,
 * resolved favicon, thumbnail, selection, menus, DnD) arrives as a prop, so the
 * extension and the landing page render the exact same geometry and materials.
 */
export function KtabCardTile({
	variant,
	title,
	url,
	favicon,
	thumb,
	thumbBackground,
	footer,
	showFooter = true,
	footerVariant = CARD_FOOTER_VARIANT,
	theme,
	shapeRole = "card",
	selected = false,
	dragging = false,
	combineActive = false,
	insertion = null,
	activeScale = false,
	className,
	iconBody,
	selectionControl,
	mediaOverlay,
	menuContent,
	linkTarget,
	linkRel,
	ariaLabel,
	titleAttr,
	draggable = true,
	onOpen,
	onKeyDown,
	dragProps,
	refreshing = false,
	decoding = false,
}: KtabCardTileProps) {
	const isLiquid = theme === "glass";
	return (
		<ContextMenu>
			<ContextMenuTrigger
				data-hover-light=""
				data-selected={selected ? "true" : undefined}
				data-dragging={dragging ? "true" : undefined}
				data-card-footer={variant === "card" ? CARD_FOOTER_VARIANT : undefined}
				className={cn(
					"dial-card group relative isolate flex h-full w-full cursor-default select-none flex-col overflow-hidden p-0 transition-[transform,box-shadow,opacity] duration-200 [-webkit-user-drag:element]",
					variant === "card" && ktabShape(shapeRole),
					variant === "card" && activeScale && "active:scale-[0.97]",
					variant === "icon" && ICON_MODE_SURFACE_CLASS,
					variant === "card" && !isLiquid && glassCardMaterial(false),
					glassFocusRing(isLiquid),
					insertion === "before" && variant === "card" && "drop-insert-before",
					insertion === "after" && variant === "card" && "drop-insert-after",
					combineActive && variant === "card" && glassDropRing(isLiquid),
					dragging && "scale-[0.985] opacity-40",
					className,
				)}
			>
				<div>
					{selectionControl}
					<a
						data-local-context-menu
						className="flex h-full min-h-0 w-full flex-col focus-visible:outline-none"
						href={url}
						target={linkTarget}
						rel={linkRel}
						aria-label={ariaLabel ?? title}
						title={titleAttr ?? title}
						onClick={onOpen}
						onKeyDown={onKeyDown}
						draggable={draggable}
						onDragStart={dragProps?.onDragStart}
						onDragEnd={dragProps?.onDragEnd}
						onDragOver={dragProps?.onDragOver}
						onDragLeave={dragProps?.onDragLeave}
						onDrop={dragProps?.onDrop}
					>
						{variant === "icon" ? (
							iconBody
						) : (
							<>
								<div
									className="thumb squircle relative flex min-h-0 flex-1 items-center justify-center overflow-hidden [--squircle-r:var(--shape-card-fallback,10px)]"
									data-refreshing={refreshing ? "true" : undefined}
									aria-busy={refreshing || decoding || undefined}
									style={
										thumbBackground
											? { background: thumbBackground }
											: undefined
									}
								>
									{thumb}
									{mediaOverlay}
								</div>
								{showFooter && (
									<div
										className={cn(
											"card-footer squircle flex shrink-0 items-center justify-start gap-1.5 rounded-b-[var(--shape-card,18px)] px-2.5 text-left [--squircle-r:var(--shape-card-fallback,10px)]",
											cardFooterMaterial(isLiquid, footerVariant),
										)}
										style={
											footerVariant === "glass"
												? { height: "var(--card-footer-h, 30px)" }
												: undefined
										}
									>
										{footer ?? (
											<>
												{favicon}
												<span className="title truncate font-medium text-[11px]">
													{title}
												</span>
											</>
										)}
									</div>
								)}
							</>
						)}
					</a>
				</div>
			</ContextMenuTrigger>
			{menuContent}
		</ContextMenu>
	);
}

export const KtabCardTileMenuContent = ContextMenuContent;
