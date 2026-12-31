import type {
	CSSProperties,
	DragEvent,
	HTMLAttributes,
	KeyboardEvent,
	MouseEvent,
	ReactElement,
	ReactNode,
	Ref,
} from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
} from "../components/input-group";
import {
	ContextMenu,
	ContextMenuTrigger,
} from "../components/motion/context-menu";
import {
	MorphPopover,
	MorphPopoverContent,
	MorphPopoverTrigger,
} from "../components/motion/popover-morph";
import { Tabs, TabsList, TabsTrigger } from "../components/motion/tabs";
import { Icon } from "../icons/icon";
import { scrollCarouselToTarget } from "../lib/carousel-scroll";
import { flatControl } from "../lib/surface";
import { cn } from "../lib/utils";
import {
	glassDropdownItem,
	glassField,
	glassFocusRing,
	glassForeground,
	glassMenu,
	glassText,
} from "./glass";
import type { GlassAppearance } from "./glass-surface";
import { KtabGlassSurface } from "./glass-surface";
import {
	GlassSegmented,
	GlassSegmentedItem,
} from "./liquid-components";
import { KtabToolbarIconButton } from "./toolbar-icon-button";
import {
	TOOLBAR,
	TOOLBAR_ICON,
	toolbarControlClassic,
	toolbarControlLiquid,
} from "./toolbar-tokens";

export type InsertPosition = "before" | "after";

export interface KtabFolderPillItem {
	id: string;
	name: string;
	active?: boolean;
	isActiveLocation?: boolean;
	selected?: boolean;
	insertion?: InsertPosition | null;
	nestActive?: boolean;
	blocked?: boolean;
	editing?: boolean;
	/** Inline rename field, rendered inside the trigger while editing. */
	renameControl?: ReactNode;
	onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
	onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
	onDragEnd?: (event: DragEvent<HTMLButtonElement>) => void;
	/** Host-owned touch drag handlers (lift → reorder), spread on the button. */
	touchDragProps?: Pick<
		HTMLAttributes<HTMLButtonElement>,
		"onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
	>;
	/** Host-owned context menu / Base UI trigger wrapper. */
	wrap?: (node: ReactElement) => ReactElement;
}

export interface KtabToolbarOverflowProps {
	folders: Array<{ id: string; name: string }>;
	activeId: string;
	onSelectFolder: (id: string) => void;
	onAddFolder: (name: string) => string;
	/** Wraps a row with the host's full context menu (default: bare ContextMenu). */
	rowMenu?: (id: string, node: ReactElement) => ReactElement;
	/** Host resolves the opaque drag payload and returns whether it is accepted. */
	onRowDragOver?: (folderId: string, event: DragEvent) => boolean;
	onRowDrop?: (folderId: string, event: DragEvent) => void;
	editingId?: string | null;
	renameControl?: (folder: { id: string; name: string }) => ReactNode;
	onCommitRename?: (id: string, name: string) => void;
	onCancelRename?: () => void;
}

export interface KtabToolbarPillProps extends GlassAppearance {
	folders: KtabFolderPillItem[];
	activeId: string;
	overflow: KtabToolbarOverflowProps;
	navigationDirection: "forward" | "back";
	showAddButton?: boolean;
	/**
	 * Narrow toolbar tier (below the compact breakpoint): pills cap tighter so
	 * more folders survive in the lane before the overflow menu takes them.
	 */
	compact?: boolean;
	onAddRoot?: () => void;
	onSelectFolder: (id: string) => void;
	onToggleSelect?: (id: string) => void;
	barRef?: Ref<HTMLDivElement>;
	/** Bar-level drag handlers (the host resolves drop intent). */
	barHandlers?: Pick<
		HTMLAttributes<HTMLDivElement>,
		"onDragOver" | "onDragLeave" | "onDrop"
	>;
	/** Called by the host's drag handlers before/after a gesture. */
	className?: string;
}

/**
 * The folder tab bar visual. All product decisions are injected: tab data,
 * active state, drop intent, rename writes and overflow actions. The component
 * owns only geometry, material, the shared Tabs primitive and the "⋯" menu.
 */
export function KtabToolbarPill(props: KtabToolbarPillProps) {
	if (props.isLiquid) return <LiquidToolbarPill {...props} />;
	return <FlatToolbarPill {...props} />;
}

function FlatToolbarPill({
	folders,
	activeId,
	overflow,
	navigationDirection,
	showAddButton = false,
	onAddRoot,
	onSelectFolder,
	onToggleSelect,
	barRef,
	barHandlers,
	className,
	compact = false,
	...appearance
}: KtabToolbarPillProps) {
	const { isLiquid, resolvedDark } = appearance;
	const compactLaneRef = useRef<HTMLDivElement | null>(null);

	// Compact carousel: reveal the active pill at the lane edge when the
	// lane mounts (a persisted active root) and whenever the active root
	// changes without a tap on the pill — keyboard focus alone left the
	// lane at scrollLeft 0 with the active pill off-screen, and the compact
	// tier hides the contextual title that would otherwise name the folder.
	// The reveal is the minimum scroll that shows the pill, flush against
	// the edge it crossed (Vivaldi Speed Dial behavior): paging right parks
	// the active pill at the right edge, paging back at the left edge, and
	// an already-visible pill never moves the lane. Applies equally to
	// swipe, tap, reload with a persisted folder, and Back/Forward.
	//
	// The lane scrolls ITSELF (scrollCarouselToTarget, clamped to its own
	// range) — never scrollIntoView, which also scrolls ancestors: near
	// the end of the lane its scrollLeft saturates and the browser kept
	// centering against the page, shifting the whole page sideways.
	// Spacious never scrolls: its folders are truncated into the overflow.
	useEffect(() => {
		if (!compact) return;
		const lane = compactLaneRef.current;
		if (!lane) return;
		const active = Array.from(
			lane.querySelectorAll<HTMLElement>("[data-tab-id]"),
		).find((el) => el.dataset.tabId === activeId);
		if (active) scrollCarouselToTarget(lane, active);
	}, [compact, activeId]);
	const addButton = showAddButton && (
		<button
			type="button"
			onClick={onAddRoot}
			aria-label="New folder"
			title="New folder"
			className={cn(
				TOOLBAR.innerSize,
				// Compact surfaces carry no internal padding (see the per-folder
				// surfaces below), so the control itself takes the full surface
				// height instead of sitting inset inside it.
				compact && TOOLBAR.standaloneSize,
				"flex shrink-0 items-center justify-center rounded-full transition-colors duration-150",
				glassFocusRing(isLiquid),
				isLiquid
					? `${glassForeground()} hover:bg-foreground/[0.10] hover:text-[var(--ktab-glass-foreground-primary)] active:bg-foreground/15`
					: "text-flat-ink hover:bg-[var(--flat-wash-hover)] active:bg-[var(--flat-wash-press)]",
			)}
		>
			<Icon name="plus" size={15} strokeWidth={TOOLBAR_ICON.strokeWidth} />
		</button>
	);
	const overflowButton = overflow.folders.length > 0 && (
		<KtabToolbarOverflow
			{...overflow}
			isLiquid={isLiquid}
			resolvedDark={resolvedDark}
		/>
	);
	const tabs = (
		<Tabs
			value={activeId}
			variant="pill"
			direction={navigationDirection}
			onValueChange={onSelectFolder}
			className="flex shrink-0 items-center"
		>
			<div
				ref={barRef}
				role="none"
				className="flex min-w-0 items-center"
				{...barHandlers}
			>
				<TabsList
					ariaLabel="Folders"
					className={cn(
						"rounded-full bg-transparent p-0",
						compact ? "gap-2" : "gap-0.5",
					)}
				>
					{folders.map((folder) =>
						compact ? (
							// Compact: no shared nav container — each folder is its
							// own floating pill surface inside the free horizontal
							// scroller below. The Tabs indicator still slides between
							// triggers; only the material ownership changes. The
							// surface carries NO internal padding on this tier: the
							// trigger fills it edge-to-edge (height from
							// TOOLBAR.groupHeight in KtabFolderPill), so the active
							// wash reaches the pill edge instead of floating inset
							// with a glass ring around it. Glass material and the
							// active colors are unchanged — only the inset goes.
							<KtabGlassSurface
								key={folder.id}
								shadowless
								variant="toolbar"
								data-compact-pill-surface="true"
								className={cn("p-0", "shrink-0 justify-center")}
								{...appearance}
							>
								<KtabFolderPill
									folder={folder}
									isLiquid={isLiquid}
									compact={compact}
									onToggleSelect={onToggleSelect}
								/>
							</KtabGlassSurface>
						) : (
							<KtabFolderPill
								key={folder.id}
								folder={folder}
								isLiquid={isLiquid}
								compact={compact}
								onToggleSelect={onToggleSelect}
							/>
						),
					)}
				</TabsList>
			</div>
		</Tabs>
	);

	if (compact) {
		// Free horizontal carousel: every folder reachable by scrolling, with
		// the "+" and the overflow (when a host still splits folders) as their
		// own pill surfaces at the end of the same lane. Native overflow — not
		// a pointer-drag carousel — is what keeps the two gestures apart: a
		// touch swipe scrolls (touch never fires HTML5 drag, so folder drag is
		// a mouse-only gesture and cannot fight the scroll), while wheel,
		// trackpad and keyboard focus (each pill scrolls itself into view on
		// focus, see KtabFolderPill) all keep working. The page's vertical
		// scroll stays intact: touch-action is untouched, so a vertical swipe
		// starting on a pill still scrolls Home.
		return (
			<div
				ref={compactLaneRef}
				data-toolbar-pill-carousel="true"
				className={cn(
					// padding-inline is the 12px bleed inset (product.css,
					// [data-toolbar-pill-carousel]) — the container bleeds
					// past the gutter, items rest 12px from the screen edge.
					"scrollbar-hidden flex min-w-0 max-w-full items-center gap-2 overflow-x-auto overscroll-x-contain py-1",
					className,
				)}
			>
				{tabs}
				{showAddButton && (
					<KtabGlassSurface
						shadowless
						variant="toolbar"
						className={cn("p-0", "shrink-0 justify-center")}
						{...appearance}
					>
						{addButton}
					</KtabGlassSurface>
				)}
				{overflow.folders.length > 0 && (
					<KtabGlassSurface
						shadowless
						variant="toolbar"
						className={cn("p-0", "shrink-0 justify-center")}
						{...appearance}
					>
						{overflowButton}
					</KtabGlassSurface>
				)}
			</div>
		);
	}

	return (
		<KtabGlassSurface
			shadowless
			variant="toolbar"
			className={cn(
				TOOLBAR.groupPadding,
				"w-max min-w-0 max-w-full gap-0.5",
				className,
			)}
			{...appearance}
		>
			{tabs}
			{addButton}
			{overflowButton}
		</KtabGlassSurface>
	);
}

// Round 4: segmented uses the LIB STANDARD selection colour (its default
// `--lg-segment-selected-color` / `--lg-selection` blue, reference Day/Week/
// Month). Only kTab's toolbar geometry (height/padding/gap) is overridden;
// the selected label ink and lens tint stay lib default.
const LIQUID_SPACIOUS_VARS = {
	"--lg-segmented-padding": "3px",
	"--lg-segment-height": "28px",
	"--lg-segment-gap": "2px",
} as CSSProperties;

const LIQUID_COMPACT_VARS = {
	"--lg-segmented-padding": "0px",
	"--lg-segment-height": "34px",
	"--lg-segment-padding": "0px",
	"--lg-segment-gap": "0px",
} as CSSProperties;

/**
 * Glass top-folders navbar: the lib's `GlassSegmented` owns the surface, the
 * active lens and the roving keyboard. Spacious mounts ONE segmented bar for
 * all folders; the add/overflow actions are sibling toolbar pills OUTSIDE the
 * tablist, so the lib lens never steals their pointer events and the tablist
 * owns only role="tab" children (axe aria-required-children). Compact mounts
 * one single-segment bar per pill because each compact pill is its own
 * free-scrolling surface - the carousel geometry that predates segmented
 * controls.
 */
function LiquidToolbarPill({
	folders,
	activeId,
	overflow,
	navigationDirection: _navigationDirection,
	showAddButton = false,
	onAddRoot,
	onSelectFolder,
	onToggleSelect,
	barRef,
	barHandlers,
	className,
	compact = false,
	isLiquid: _isLiquid,
	resolvedDark,
	prefersContrastMore,
	cornerScale,
}: KtabToolbarPillProps) {
	const compactLaneRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		if (!compact) return;
		const lane = compactLaneRef.current;
		if (!lane) return;
		const active = Array.from(
			lane.querySelectorAll<HTMLElement>("[data-tab-id]"),
		).find((el) => el.dataset.tabId === activeId);
		if (active) scrollCarouselToTarget(lane, active);
	}, [compact, activeId]);

	const addButton = showAddButton && (
		<button
			type="button"
			onClick={onAddRoot}
			aria-label="New folder"
			title="New folder"
			className={cn(
				TOOLBAR.standaloneSize,
				"flex shrink-0 items-center justify-center rounded-full transition-colors duration-150",
				glassFocusRing(true),
				glassForeground(),
				"hover:bg-foreground/[0.10] hover:text-[var(--ktab-glass-foreground-primary)] active:bg-foreground/15",
			)}
		>
			<Icon name="plus" size={15} strokeWidth={TOOLBAR_ICON.strokeWidth} />
		</button>
	);
	const overflowButton = overflow.folders.length > 0 && (
		<KtabToolbarOverflow
			{...overflow}
			isLiquid
			resolvedDark={resolvedDark}
		/>
	);
	const renderPill = (folder: KtabFolderPillItem) => (
		<KtabFolderPillLiquid
			key={folder.id}
			folder={folder}
			compact={compact}
			onToggleSelect={onToggleSelect}
			onSelectFolder={onSelectFolder}
		/>
	);
	// Inline rename is its own sibling glass pill, NOT a child of the
	// GlassSegmented tablist: a tablist must only own role=tab children
	// (aria-required-children) and a role=tab containing the focused rename
	// input would be nested-interactive. The input keeps its own key handling,
	// so the lib lens never steals typing; on commit the folder returns to the
	// segmented bar as a normal GlassSegmentedItem.
	const renderEditingPill = (folder: KtabFolderPillItem) => (
		<KtabGlassSurface
			key={`editing-${folder.id}`}
			shadowless
			variant="toolbar"
			isLiquid
			resolvedDark={resolvedDark}
			prefersContrastMore={prefersContrastMore}
			cornerScale={cornerScale}
			data-tab-editing="true"
			data-tab-id={folder.id}
			className={cn(
				"h-[34px] shrink-0 px-3",
				compact ? "w-[124px] max-w-[124px]" : "w-[150px] max-w-[180px]",
			)}
		>
			{folder.renameControl}
		</KtabGlassSurface>
	);
	const tabFolders = folders.filter((folder) => !folder.editing);
	const editingFolders = folders.filter((folder) => folder.editing);

	if (compact) {
		return (
			<div
				ref={compactLaneRef}
				data-toolbar-pill-carousel="true"
				className={cn(
					"scrollbar-hidden flex min-w-0 max-w-full items-center gap-2 overflow-x-auto overscroll-x-contain py-1",
					className,
				)}
			>
				<div
					ref={barRef}
					role="none"
					className="flex min-w-0 shrink-0 items-center gap-2"
					{...barHandlers}
				>
					{folders.map((folder) =>
						folder.editing ? (
							renderEditingPill(folder)
						) : (
							<GlassSegmented
								key={folder.id}
								value={folder.active ? folder.id : null}
								onValueChange={(value) => onSelectFolder(value)}
								kind="tabs"
								aria-label={folder.name}
								material="regular"
								radius="capsule"
								labelsInGlass={false}
								data-compact-pill-surface="true"
								className="shrink-0 justify-center p-0"
								style={LIQUID_COMPACT_VARS}
							>
								{renderPill(folder)}
							</GlassSegmented>
						),
					)}
				</div>
				{showAddButton && (
					<KtabGlassSurface
						shadowless
						variant="toolbar"
						isLiquid
						resolvedDark={resolvedDark}
						prefersContrastMore={prefersContrastMore}
						cornerScale={cornerScale}
						className="shrink-0 justify-center p-0"
					>
						{addButton}
					</KtabGlassSurface>
				)}
				{overflow.folders.length > 0 && (
					<KtabGlassSurface
						shadowless
						variant="toolbar"
						isLiquid
						resolvedDark={resolvedDark}
						prefersContrastMore={prefersContrastMore}
						cornerScale={cornerScale}
						className="h-[34px] w-[34px] shrink-0 justify-center p-0"
					>
						{overflowButton}
					</KtabGlassSurface>
				)}
			</div>
		);
	}

	return (
		<div
			ref={barRef}
			role="none"
			className={cn(
				"flex min-w-0 max-w-full items-center gap-2",
				className,
			)}
			{...barHandlers}
		>
			<GlassSegmented
				value={activeId}
				onValueChange={(value) => onSelectFolder(value)}
				kind="tabs"
				aria-label="Folders"
				material="regular"
				radius="capsule"
				labelsInGlass={false}
				data-ktab-toolbar-pill="true"
				className={cn(
					TOOLBAR.groupPadding,
					"w-max min-w-0 max-w-full gap-0.5",
				)}
				style={LIQUID_SPACIOUS_VARS}
			>
				{tabFolders.map(renderPill)}
			</GlassSegmented>
			{editingFolders.map(renderEditingPill)}
			{showAddButton && (
				<KtabGlassSurface
					shadowless
					variant="toolbar"
					isLiquid
					resolvedDark={resolvedDark}
					prefersContrastMore={prefersContrastMore}
					cornerScale={cornerScale}
					className="shrink-0 justify-center p-0"
				>
					{addButton}
				</KtabGlassSurface>
			)}
			{overflow.folders.length > 0 && (
				<KtabGlassSurface
					shadowless
					variant="toolbar"
					isLiquid
					resolvedDark={resolvedDark}
					prefersContrastMore={prefersContrastMore}
					cornerScale={cornerScale}
					className="h-[34px] w-[34px] shrink-0 justify-center p-0"
				>
					{overflowButton}
				</KtabGlassSurface>
			)}
		</div>
	);
}

interface KtabFolderPillLiquidProps {
	folder: KtabFolderPillItem;
	compact?: boolean;
	onToggleSelect?: (id: string) => void;
	onSelectFolder?: (id: string) => void;
}

function KtabFolderPillLiquid({
	folder,
	compact = false,
	onToggleSelect,
	onSelectFolder,
}: KtabFolderPillLiquidProps) {
	const {
		id,
		name,
		active = false,
		selected = false,
		insertion = null,
		nestActive = false,
		blocked = false,
		onDragStart,
		onDragEnd,
		touchDragProps,
		wrap,
	} = folder;

	const baseClass = cn(
		"relative z-10 flex-none select-none truncate px-3 text-[13px] [-webkit-user-drag:element]",
		compact ? "max-w-[120px]" : "max-w-[160px]",
		glassFocusRing(true),
		active && "font-medium",
		toolbarControlLiquid(active),
		compact && TOOLBAR.groupHeight,
		selected && "ring-1 ring-foreground/40 ring-inset",
	);
	const dropClass = nestActive
		? cn("bg-foreground/10 ring-1 ring-foreground/30", glassForeground())
		: "";

	const trigger = (
		<ContextMenuTrigger title={name}>
			<GlassSegmentedItem
				value={id}
				data-local-context-menu
				data-tab-id={id}
				data-drop-blocked={blocked || undefined}
				title={name}
				draggable
				onClick={(event) => {
					if (event.metaKey || event.ctrlKey) {
						event.preventDefault();
						onToggleSelect?.(id);
						// Consume FolderTabs' suppressed-navigation flag even when
						// the meta-click landed on the already-active tab (the lib
						// segmented control only reports value CHANGES).
						onSelectFolder?.(id);
					}
				}}
				onDragStart={onDragStart}
				onDragEnd={onDragEnd}
				{...touchDragProps}
				onFocus={
					compact
						? (event) => {
								const lane = event.currentTarget.closest<HTMLElement>(
									"[data-toolbar-pill-carousel]",
								);
								if (lane) {
									scrollCarouselToTarget(lane, event.currentTarget);
								}
							}
						: undefined
				}
				className={cn(
					baseClass,
					dropClass,
					insertion === "before" && "tab-insert-before",
					insertion === "after" && "tab-insert-after",
				)}
			>
				<span className="truncate">{name}</span>
			</GlassSegmentedItem>
		</ContextMenuTrigger>
	);
	return wrap ? wrap(trigger) : <ContextMenu>{trigger}</ContextMenu>;
}

interface KtabFolderPillProps {
	folder: KtabFolderPillItem;
	isLiquid: boolean;
	compact?: boolean;
	onToggleSelect?: (id: string) => void;
}

function KtabFolderPill({
	folder,
	isLiquid,
	compact = false,
	onToggleSelect,
}: KtabFolderPillProps) {
	const {
		id,
		name,
		active = false,
		selected = false,
		insertion = null,
		nestActive = false,
		blocked = false,
		editing = false,
		renameControl,
		onDragStart,
		onDragEnd,
		touchDragProps,
		wrap,
	} = folder;

	const baseClass = cn(
		"select-none truncate px-3 text-[13px] [-webkit-user-drag:element]",
		compact ? "max-w-[120px]" : "max-w-[160px]",
		glassFocusRing(isLiquid),
		active && "font-medium",
		isLiquid ? toolbarControlLiquid(active) : toolbarControlClassic(active),
		// Compact surfaces have no internal padding, so the trigger takes the
		// full surface height (34px) and the active wash fills the pill.
		// Replaces the inset control height from toolbarControl* above.
		compact && TOOLBAR.groupHeight,
		selected &&
			(isLiquid
				? "ring-1 ring-foreground/40 ring-inset"
				: "ring-1 ring-flat-edge-strong ring-inset"),
	);

	const dropClass = nestActive
		? isLiquid
			? cn("bg-foreground/10 ring-1 ring-foreground/30", glassForeground())
			: "bg-[var(--flat-wash-hover)] text-flat-ink ring-1 ring-flat-edge-strong"
		: "";
	const indicatorClass = cn(
		"pointer-events-none",
		isLiquid ? "bg-foreground/10" : "bg-[var(--flat-wash-press)] shadow-none",
		nestActive &&
			(isLiquid ? "ring-1 ring-foreground/30" : "ring-1 ring-flat-edge-strong"),
	);

	if (editing) {
		return (
			<TabsTrigger
				value={id}
				className={cn(baseClass, "flex items-center")}
				indicatorClassName={indicatorClass}
				render={
					<div
						className={cn(
							"flex items-center px-3",
							compact ? "max-w-[120px]" : "max-w-[160px]",
							compact && TOOLBAR.groupHeight,
						)}
					>
						{renameControl}
					</div>
				}
			/>
		);
	}

	const trigger = (
		<TabsTrigger
			value={id}
			className={cn(
				baseClass,
				dropClass,
				insertion === "before" && "tab-insert-before",
				insertion === "after" && "tab-insert-after",
			)}
			indicatorClassName={indicatorClass}
			render={
				<ContextMenuTrigger title={name}>
					<button
						data-local-context-menu
						data-tab-id={id}
						data-drop-blocked={blocked || undefined}
						type="button"
						title={name}
						draggable
						onClick={(event) => {
							if (event.metaKey || event.ctrlKey) {
								event.preventDefault();
								onToggleSelect?.(id);
							}
						}}
						onDragStart={onDragStart}
						onDragEnd={onDragEnd}
						{...touchDragProps}
						onFocus={
							compact
								? (event) => {
										// Lane-local reveal only (see the carousel
										// effect above): focus must never scroll
										// ancestors of the lane.
										const lane = event.currentTarget.closest<HTMLElement>(
											"[data-toolbar-pill-carousel]",
										);
										if (lane) {
											scrollCarouselToTarget(lane, event.currentTarget);
										}
									}
								: undefined
						}
					>
						{name}
					</button>
				</ContextMenuTrigger>
			}
		/>
	);
	return wrap ? wrap(trigger) : <ContextMenu>{trigger}</ContextMenu>;
}

type InternalOverflowProps = KtabToolbarOverflowProps & {
	isLiquid: boolean;
	resolvedDark: boolean;
};

function RowMenu({
	id,
	menu,
	children,
}: {
	id: string;
	menu?: (id: string, node: ReactElement) => ReactElement;
	children: ReactElement;
}) {
	const trigger = (
		<ContextMenuTrigger>
			{children as ReactElement<HTMLAttributes<HTMLElement>>}
		</ContextMenuTrigger>
	);
	return menu ? menu(id, trigger) : <ContextMenu>{trigger}</ContextMenu>;
}

/**
 * The "⋯" dropdown. Same geometry as every other toolbar control; the top
 * field switches into create mode in place instead of stacking a second input.
 */
function KtabToolbarOverflow({
	folders,
	activeId,
	onSelectFolder,
	onAddFolder,
	rowMenu,
	onRowDragOver,
	onRowDrop,
	editingId,
	renameControl,
	isLiquid,
	resolvedDark,
}: InternalOverflowProps) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [creating, setCreating] = useState(false);
	const [newName, setNewName] = useState("");
	const [dropId, setDropId] = useState<string | null>(null);
	const [justCreatedId, setJustCreatedId] = useState<string | null>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const contextMenuPress = useRef(false);

	const filtered = query.trim()
		? folders.filter((f) => f.name.toLowerCase().includes(query.toLowerCase()))
		: folders;
	const canConfirm = newName.trim().length > 0;

	const closeMenu = useCallback(() => {
		setOpen(false);
		setQuery("");
		setCreating(false);
		setNewName("");
		setDropId(null);
		setJustCreatedId(null);
	}, []);

	const handleSelect = useCallback(
		(id: string) => {
			onSelectFolder(id);
			closeMenu();
		},
		[onSelectFolder, closeMenu],
	);

	const handleCreate = useCallback(() => {
		const name = newName.trim();
		if (!name) return;
		const id = onAddFolder(name);
		setCreating(false);
		setNewName("");
		setQuery("");
		setJustCreatedId(id);
		requestAnimationFrame(() => {
			listRef.current
				?.querySelector(`[data-folder-row="${id}"]`)
				?.scrollIntoView({ block: "nearest" });
		});
	}, [newName, onAddFolder]);

	function enterCreateMode() {
		setCreating(true);
		requestAnimationFrame(() => inputRef.current?.select());
	}
	function exitCreateMode() {
		setCreating(false);
		setNewName("");
		requestAnimationFrame(() => inputRef.current?.focus());
	}

	useEffect(() => {
		if (!open) return;
		const mark = (event: PointerEvent) => {
			const target = event.target as Element | null;
			contextMenuPress.current = !!target?.closest?.(
				"[data-context-menu-portal]",
			);
			queueMicrotask(() => {
				contextMenuPress.current = false;
			});
		};
		window.addEventListener("pointerdown", mark, true);
		return () => window.removeEventListener("pointerdown", mark, true);
	}, [open]);

	const handleOpenChange = useCallback(
		(next: boolean) => {
			if (!next && contextMenuPress.current) return;
			if (next) setOpen(true);
			else closeMenu();
		},
		[closeMenu],
	);

	function handleRowDragOver(folder: { id: string; name: string }) {
		return (e: DragEvent) => {
			if (onRowDragOver?.(folder.id, e)) setDropId(folder.id);
			else setDropId((prev) => (prev === folder.id ? null : prev));
		};
	}

	function handleRowDrop(folder: { id: string; name: string }) {
		return (e: DragEvent) => {
			e.preventDefault();
			e.stopPropagation();
			setDropId(null);
			onRowDrop?.(folder.id, e);
		};
	}

	useEffect(() => {
		if (!open) return;
		const id = setTimeout(() => inputRef.current?.focus(), 60);
		return () => clearTimeout(id);
	}, [open]);

	return (
		<MorphPopover open={open} onOpenChange={handleOpenChange}>
			<MorphPopoverTrigger>
				<span className="inline-flex">
					<KtabToolbarIconButton
						icon="ellipsis"
						label="More folders"
						active={open}
						insideSurface
						onClick={() => setOpen(!open)}
						isLiquid={isLiquid}
						resolvedDark={resolvedDark}
					/>
				</span>
			</MorphPopoverTrigger>
			<MorphPopoverContent
				side="bottom"
				align="end"
				sideOffset={6}
				className={cn(
					glassMenu(isLiquid, resolvedDark),
					"flex max-h-[260px] w-52 min-w-0 max-w-[calc(100vw-1.5rem)] flex-col",
				)}
			>
				<div className="contents">
					<div className="pb-1">
						<InputGroup
							className={cn("h-9 w-full min-w-0", glassField(isLiquid))}
						>
							<InputGroupAddon
								align="inline-start"
								className="py-0 pr-0.5 pl-3"
							>
								<Icon
									name="search"
									size={14}
									aria-hidden="true"
									className={cn("size-3.5 shrink-0", glassForeground())}
								/>
							</InputGroupAddon>
							<InputGroupInput
								ref={inputRef}
								type="text"
								placeholder={creating ? "Folder name..." : "Search folders..."}
								aria-label={creating ? "New folder name" : "Search folders"}
								value={creating ? newName : query}
								onChange={(e) =>
									creating
										? setNewName(e.target.value)
										: setQuery(e.target.value)
								}
								onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
									if (e.key === "Enter" && creating) {
										e.preventDefault();
										handleCreate();
									} else if (e.key === "Escape" && creating) {
										e.stopPropagation();
										exitCreateMode();
									}
								}}
								className={cn(
									"h-9 min-w-0 py-0 text-[13px]",
									isLiquid
										? cn(
												glassForeground(),
												"placeholder:text-[var(--ktab-glass-foreground-secondary)]",
											)
										: "text-foreground placeholder:text-muted-foreground",
								)}
							/>
							<InputGroupAddon align="inline-end" className="py-0 pr-1 pl-0">
								<button
									type="button"
									aria-label={
										creating
											? canConfirm
												? "Create folder"
												: "Folder name required"
											: "New folder"
									}
									aria-expanded={creating}
									onClick={() => {
										if (!creating) enterCreateMode();
										else if (canConfirm) handleCreate();
									}}
									className={cn(
										"flex size-6 shrink-0 items-center justify-center rounded-full transition-colors",
										creating && canConfirm
											? isLiquid
												? cn(
														"bg-foreground/10 hover:bg-foreground/15",
														glassForeground(),
													)
												: `${flatControl()} text-flat-ink`
											: isLiquid
												? cn(
														glassForeground(),
														"hover:bg-foreground/10 hover:text-[var(--ktab-glass-foreground-primary)] active:bg-foreground/15",
													)
												: "text-flat-ink-muted hover:bg-flat-sunken-raised hover:text-flat-ink active:bg-flat-sunken",
									)}
								>
									<Icon
										name={creating && canConfirm ? "check" : "plus"}
										size={13}
									/>
								</button>
							</InputGroupAddon>
						</InputGroup>
					</div>
					<div
						ref={listRef}
						className="scrollbar-hidden max-h-[196px] min-h-0 flex-1 overflow-y-auto overscroll-contain"
					>
						{filtered.length === 0 ? (
							<div
								className={cn(
									"px-3 py-4 text-center text-[12px]",
									glassText(isLiquid, "muted", resolvedDark),
								)}
							>
								{creating
									? "Type a name, then press Enter"
									: "No folders found"}
							</div>
						) : (
							filtered.map((folder, index) => {
								// The bottom-most row follows the menu container's
								// concentric edge radius (lib menu edge rule: container
								// radius - inset).
								const edge =
									index === filtered.length - 1
										? "ktab-menu-edge-bottom"
										: undefined;
								return editingId === folder.id ? (
									<div
										key={folder.id}
										className={cn(
											"flex w-full items-center gap-2",
											glassDropdownItem(isLiquid, resolvedDark),
											edge,
										)}
									>
										<Icon name="folder" size={14} className="shrink-0" />
										{renameControl?.(folder) ?? <span>{folder.name}</span>}
									</div>
								) : (
									<RowMenu key={folder.id} id={folder.id} menu={rowMenu}>
										<button
											type="button"
											data-local-context-menu
											data-folder-row={folder.id}
											onClick={() => handleSelect(folder.id)}
											onDragOver={handleRowDragOver(folder)}
											onDragLeave={() =>
												setDropId((prev) => (prev === folder.id ? null : prev))
											}
											onDrop={handleRowDrop(folder)}
											className={cn(
												"flex w-full items-center gap-2",
												glassDropdownItem(isLiquid, resolvedDark),
												edge,
												folder.id === activeId
													? isLiquid
														? "bg-[var(--ktab-nav-selection)] text-[var(--ktab-nav-selection-foreground)] hover:bg-[var(--ktab-nav-selection)] hover:text-[var(--ktab-nav-selection-foreground)]"
														: "bg-muted"
													: "",
												dropId === folder.id &&
													(isLiquid
														? cn(
																"bg-[color-mix(in_srgb,var(--ktab-accent)_28%,transparent)] ring-1 ring-[var(--ktab-accent)]",
																"text-[var(--ktab-accent-foreground)]",
															)
														: "bg-accent text-accent-foreground ring-1 ring-ring"),
												justCreatedId === folder.id &&
													(isLiquid
														? "bg-[color-mix(in_srgb,var(--ktab-accent)_22%,transparent)] ring-1 ring-[var(--ktab-accent)]"
														: "bg-accent/70 text-accent-foreground ring-1 ring-ring/40"),
											)}
										>
											<Icon name="folder" size={14} className="shrink-0" />
											<span className="truncate">{folder.name}</span>
											{folder.id === activeId && (
												<Icon name="check" size={13} className="ml-auto shrink-0" />
											)}
										</button>
									</RowMenu>
								);
							})
						)}
					</div>
				</div>
			</MorphPopoverContent>
		</MorphPopover>
	);
}

export { KtabToolbarOverflow };
