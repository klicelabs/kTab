import {
	type DragEvent,
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
	useState,
} from "react";
import {
	ContextMenu,
	ContextMenuTrigger,
} from "../components/motion/context-menu";
import { Icon } from "../icons/icon";
import { ktabShape } from "../lib/shapes";
import { cn } from "../lib/utils";
import { CARD_FOOTER_VARIANT, cardFooterMaterial } from "./card-footer";
import {
	glassCardMaterial,
	glassDropRing,
	glassFocusRing,
	glassForeground,
	glassMaterial,
} from "./glass";
import { useKtabGlassRegistration } from "./glass-registration";

export interface KtabFolderTileProps {
	variant: "icon" | "card";
	name: string;
	itemCount: number;
	/** Card-mode mini tiles, including empty placeholders, in grid order. */
	previews?: ReactNode[];
	/** Icon-mode preview slots in `iconFolderPreviewSlots` order. */
	iconPreviews?: ReactNode[];
	/** Count used by the icon tile's `data-count` and the `+N` badge. */
	iconPreviewCount?: number;
	theme: "glass" | "flat";
	dark?: boolean;
	shapeRole?: "card" | "thumbnail";
	selected?: boolean;
	dragging?: boolean;
	dropActive?: boolean;
	refuseGroup?: boolean;
	reordering?: boolean;
	editing?: boolean;
	showOpenAction?: boolean;
	insertion?: "before" | "after" | null;
	/** Opt-in glass pane around the icon tile (extension setting). */
	tileSurface?: boolean;
	className?: string;
	selectionControl?: ReactNode;
	/** Replaces the name label while renaming. */
	nameControl?: ReactNode;
	/** The explicit "open" chevron rendered beside the card footer. */
	openControl?: ReactNode;
	/** Wraps the icon tile (the extension's GlassSurface pane). */
	iconWrapper?: (node: ReactNode) => ReactNode;
	menuContent?: ReactNode;
	onClick?: (event: MouseEvent<HTMLElement>) => void;
	onSelect?: (event: MouseEvent<HTMLElement>) => void;
	onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
	draggable?: boolean;
	dragProps?: {
		onDragStart?: (event: DragEvent<HTMLElement>) => void;
		onDragEnd?: (event: DragEvent<HTMLElement>) => void;
		onDragOver?: (event: DragEvent<HTMLElement>) => void;
		onDragLeave?: (event: DragEvent<HTMLElement>) => void;
		onDrop?: (event: DragEvent<HTMLElement>) => void;
	};
	ariaLabel?: string;
}

/**
 * The visual shell of a folder tile. Pure: previews, renaming, selection and
 * menus are injected by the host. Both the extension and the landing page
 * render this component, so the silhouette, footer and mosaic cannot drift.
 */
export function KtabFolderTile({
	variant,
	name,
	itemCount,
	previews = [],
	iconPreviews = [],
	iconPreviewCount = 0,
	theme,
	shapeRole = "card",
	selected = false,
	dragging = false,
	dropActive = false,
	refuseGroup = false,
	editing = false,
	showOpenAction = false,
	insertion = null,
	tileSurface = false,
	className,
	selectionControl,
	nameControl,
	openControl,
	iconWrapper,
	menuContent,
	onClick,
	onKeyDown,
	draggable = true,
	dragProps,
	ariaLabel,
}: KtabFolderTileProps) {
	const isLiquid = theme === "glass";
	const hasPreviews = previews.length > 0;
	const overflowCount = Math.max(0, iconPreviewCount - 9);
	const label =
		ariaLabel ??
		`${showOpenAction ? "Select" : "Open"} folder ${name}${selected ? ", selected" : ""}`;
	// Folder card (card mode) and the icon tile (icon mode without the opt-in
	// glass pane wrapper) are lib surfaces: the lib draws the single glass
	// body from the element's own --shape-* radius; the CSS recipe only paints
	// before registration / without a scene.
	const [cardSurface, setCardSurface] = useState<HTMLElement | null>(null);
	const [iconFolderSurface, setIconFolderSurface] =
		useState<HTMLElement | null>(null);
	useKtabGlassRegistration(
		cardSurface,
		variant === "card" && isLiquid,
		{ material: "regular" },
		"folder-tile-card",
	);
	useKtabGlassRegistration(
		iconFolderSurface,
		variant === "icon" && isLiquid && !tileSurface,
		{ material: "regular" },
		"folder-tile-icon",
	);

	const iconTile = (
		<>
			<div
				ref={setIconFolderSurface}
				className={cn(
					"icon-folder-tile squircle",
					// When the opt-in pane wraps the tile (GlassSurface tile) the
					// wrapper IS the lib surface: the inner tile paints no glass.
					tileSurface ? "bg-transparent" : glassMaterial(isLiquid, "menu", "dense"),
					dropActive && "icon-folder-tile-drop-active",
					insertion === "before" && "icon-drop-insert-before",
					insertion === "after" && "icon-drop-insert-after",
				)}
			>
				<button
					data-local-context-menu
					type="button"
					className={cn(
						"icon-folder-open-surface absolute inset-0 z-0 size-full cursor-default text-left",
						glassFocusRing(isLiquid),
					)}
					aria-label={editing ? `Rename folder ${name}` : label}
					title={name}
					onClick={onClick}
					onKeyDown={onKeyDown}
				/>
				{iconPreviewCount > 0 ? (
					<div
						className="icon-folder-preview relative z-10"
						data-count={Math.min(iconPreviewCount, 9)}
					>
						{iconPreviews}
					</div>
				) : (
					<div className="icon-folder-empty pointer-events-none relative z-10">
						<Icon name="folder" size={42} strokeWidth={1.5} />
					</div>
				)}
				{overflowCount > 0 && (
					<span aria-hidden="true" className="icon-folder-overflow-badge">
						+{overflowCount}
					</span>
				)}
			</div>
			{nameControl ?? (
				<span className={cn("icon-label", tileSurface && "icon-label-glass")}>
					{name}
				</span>
			)}
		</>
	);

	return (
		<ContextMenu>
			<ContextMenuTrigger
				data-hover-tile=""
				data-selected={selected ? "true" : undefined}
				data-dragging={dragging ? "true" : undefined}
				data-card-footer={variant === "card" ? CARD_FOOTER_VARIANT : undefined}
				draggable={variant === "icon" ? draggable : undefined}
				onDragStart={variant === "icon" ? dragProps?.onDragStart : undefined}
				onDragEnd={variant === "icon" ? dragProps?.onDragEnd : undefined}
				onDragOver={variant === "icon" ? dragProps?.onDragOver : undefined}
				onDragLeave={variant === "icon" ? dragProps?.onDragLeave : undefined}
				onDrop={variant === "icon" ? dragProps?.onDrop : undefined}
				aria-invalid={refuseGroup || undefined}
				data-group-refused={refuseGroup || undefined}
				className={cn(
					"dial-card group/folder relative isolate flex h-full w-full select-none flex-col transition-[transform,box-shadow,opacity] duration-150 [-webkit-user-drag:element]",
					variant === "card" && ktabShape(shapeRole),
					variant === "card" && "overflow-hidden",
					variant === "icon" && "overflow-visible rounded-none",
					variant === "card" && glassCardMaterial(isLiquid),
					insertion === "before" && variant === "card" && "drop-insert-before",
					insertion === "after" && variant === "card" && "drop-insert-after",
					dropActive && variant === "card" && glassDropRing(isLiquid),
					dragging && "scale-[0.985] opacity-40",
					className,
				)}
			>
				<div
					ref={setCardSurface}
					className="relative flex h-full w-full min-w-0 flex-col"
				>
					{selectionControl}
					{variant === "icon" ? (
						<div className="icon-folder-layout flex h-full w-full min-w-0 flex-col items-center text-left">
							{tileSurface ? iconWrapper?.(iconTile) : iconTile}
						</div>
					) : (
						<>
							<button
								data-local-context-menu
								type="button"
								className={cn(
									"flex h-full w-full min-w-0 flex-col text-left active:scale-[0.97]",
									glassFocusRing(isLiquid),
								)}
								aria-label={label}
								title={name}
								onClick={onClick}
								onKeyDown={onKeyDown}
								draggable={draggable}
								onDragStart={dragProps?.onDragStart}
								onDragEnd={dragProps?.onDragEnd}
								onDragOver={dragProps?.onDragOver}
								onDragLeave={dragProps?.onDragLeave}
								onDrop={dragProps?.onDrop}
							>
								{/* Inset the preview grid from the card edge: the same 6px rhythm it
								    uses between thumbs, so the four mini tiles read as a set inside
								    the folder instead of touching its silhouette. */}
								<div className="relative min-h-0 flex-1 overflow-hidden p-1.5">
									{hasPreviews ? (
										<div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-1.5">
											{previews}
										</div>
									) : (
										<div className="flex h-full w-full items-center justify-center">
											<Icon
												name="folder"
												size={32}
												className={cn(
													"transition-colors",
													isLiquid ? glassForeground() : "text-flat-ink",
												)}
											/>
										</div>
									)}
									<span
										className={cn(
											"absolute top-2 right-2 rounded-full px-1.5 text-[10px]",
											isLiquid
												? "bg-black/45 text-white/80"
												: "bg-muted text-muted-foreground",
										)}
									>
										{itemCount}
									</span>
								</div>
								<div
									className={cn(
										"card-footer squircle flex shrink-0 items-center justify-start gap-1.5 rounded-b-[var(--shape-card,18px)] px-2.5 text-left [--squircle-r:var(--shape-card-fallback,10px)]",
										cardFooterMaterial(isLiquid),
										showOpenAction && !editing && "pr-8",
									)}
									style={
										CARD_FOOTER_VARIANT === "glass"
											? { height: "var(--card-footer-h, 30px)" }
											: undefined
									}
								>
									<Icon
										name="folder"
										size={14}
										className={cn(
											"shrink-0",
											CARD_FOOTER_VARIANT === "glass" &&
												isLiquid &&
												glassForeground(),
										)}
									/>
									{nameControl ?? (
										<span className="title min-w-0 flex-1 truncate text-left font-medium text-[11px]">
											{name}
										</span>
									)}
								</div>
							</button>
							{showOpenAction && !editing ? openControl : null}
						</>
					)}
				</div>
			</ContextMenuTrigger>
			{menuContent}
		</ContextMenu>
	);
}
