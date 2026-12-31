import { Button } from "@ktab/ui/components/button";
import { ButtonGroup } from "@ktab/ui/components/button-group";
import { MorphSegment } from "@ktab/ui/components/motion/expandable-control";
import { Icon } from "@ktab/ui/icons/icon";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { flatSeparator, flatSurface } from "@ktab/ui/lib/surface";
import { glassForeground } from "@ktab/ui/product/glass";
import { GlassToolbar } from "@ktab/ui/product/liquid-components";
import {
	TOOLBAR,
	TOOLBAR_ICON,
	toolbarIconClass,
	toolbarIconSize,
} from "@ktab/ui/product/toolbar-tokens";
import { type CSSProperties, useEffect, useRef } from "react";
import { cn } from "../../../lib/utils";
import { useAppearance } from "../appearance-provider";

interface ToolbarActionsProps {
	onSettings: () => void;
	onSearch?: () => void;
	compactSearch?: boolean;
}

/**
 * Full-bleed action cluster (Search + Settings).
 *
 * Glass uses the lib's `GlassToolbar` (one lib surface, glass hover pill
 * sliding between the real buttons, arrow/Home/End roving keyboard); Flat
 * keeps the calm ButtonGroup. Both keep our 34px surface geometry, the
 * persistent MorphSegment search morph, focus handoff on collapse and the
 * divider fade rules.
 */
const TOOLBAR_VARS = {
	"--lg-toolbar-padding": "0px",
	"--lg-toolbar-gap": "0px",
	"--lg-toolbar-item-size": "34px",
} as CSSProperties;

export function ToolbarActions({
	onSettings,
	onSearch,
	compactSearch = false,
}: ToolbarActionsProps) {
	const { isLiquid } = useAppearance();
	const searchButtonRef = useRef<HTMLButtonElement>(null);
	const settingsButtonRef = useRef<HTMLButtonElement>(null);
	const prevCompactSearchRef = useRef(compactSearch);

	// Focus safety on collapse: if focus sits on the search segment when
	// it folds away, land it on Settings (same cluster) - never <body>.
	useEffect(() => {
		const was = prevCompactSearchRef.current;
		prevCompactSearchRef.current = compactSearch;
		if (was && !compactSearch && document.activeElement === searchButtonRef.current) {
			settingsButtonRef.current?.focus({ preventScroll: true });
		}
	}, [compactSearch]);

	const segment = cn(
		"relative h-full hover:bg-transparent active:bg-transparent active:translate-y-px aria-expanded:bg-transparent",
		TOOLBAR.controlWidth,
		isLiquid
			? `${glassForeground()} aria-expanded:text-[var(--ktab-glass-foreground-primary)]`
			: "text-flat-ink aria-expanded:text-flat-ink",
	);
	const glyph = (name: "search" | "settings") => (
		<Icon
			name={name}
			size={toolbarIconSize(name)}
			strokeWidth={TOOLBAR_ICON.strokeWidth}
			className={cn("relative z-[1]", toolbarIconClass(name))}
			aria-hidden="true"
		/>
	);
	const face = (
		<span
			aria-hidden="true"
			className={cn(
				"toolbar-action-hover pointer-events-none absolute inset-[2px] rounded-full opacity-0 transition-opacity duration-150",
				isLiquid ? "bg-foreground/[0.10]" : "bg-[var(--flat-wash-hover)]",
			)}
		/>
	);
	const buttons = (
		<>
			{onSearch && (
				<MorphSegment
					key="search"
					expanded={compactSearch}
					icon={glyph("search")}
					face={face}
					ariaLabel="Search"
					aria-haspopup="listbox"
					aria-controls="ktab-search-results"
					data-compact-search-control="true"
					data-lg-toolbar-item={isLiquid ? "" : undefined}
					onClick={onSearch}
					className={segment}
					buttonRef={searchButtonRef}
				/>
			)}
			{onSearch && (
				<span
					key="divider"
					aria-hidden="true"
					data-toolbar-action-divider="true"
					className={cn(
						"h-[18px] w-px shrink-0 self-center transition-opacity duration-150",
						!compactSearch && "opacity-0",
						isLiquid ? "bg-foreground/15" : flatSeparator("vertical"),
					)}
				/>
			)}
			<Button
				key="settings"
				ref={settingsButtonRef}
				variant="ghost"
				size="icon"
				onClick={onSettings}
				aria-label="Settings"
				aria-expanded={false}
				aria-controls="settings-sidebar"
				id="settings-trigger"
				data-settings-ui="true"
				data-lg-toolbar-item={isLiquid ? "" : undefined}
				className={segment}
			>
				{face}
				{glyph("settings")}
			</Button>
		</>
	);
	const groupProps = {
		"aria-label": "Search and settings",
		"data-toolbar-actions": "true",
		className: cn(TOOLBAR.groupHeight, "shrink-0"),
	};
	if (isLiquid) {
		return (
			<GlassToolbar
				{...groupProps}
				material="regular"
				radius="capsule"
				style={TOOLBAR_VARS}
			>
				{buttons}
			</GlassToolbar>
		);
	}
	return (
		<ButtonGroup
			{...groupProps}
			className={cn(
				groupProps.className,
				ktabShape("toolbarGroup"),
				flatSurface("floating"),
				"shadow-none",
			)}
		>
			{buttons}
		</ButtonGroup>
	);
}
