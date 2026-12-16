import { Button } from "@ktab/ui/components/button";
import { ButtonGroup } from "@ktab/ui/components/button-group";
import { GlassButtonGroup } from "@ktab/ui/components/glass-button-group";
import { Icon } from "@ktab/ui/icons/icon";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { flatSeparator, flatSurface } from "@ktab/ui/lib/surface";
import {
	glassForeground,
	glassLensVeil,
	glassLiquidProps,
} from "@ktab/ui/product/glass";
import {
	TOOLBAR,
	TOOLBAR_ICON,
	toolbarIconClass,
	toolbarIconSize,
} from "@ktab/ui/product/toolbar-tokens";
import { MorphSegment } from "@ktab/ui/components/motion/expandable-control";
import { useEffect, useRef } from "react";
import { cn } from "../../../lib/utils";
import { useAppearance, useGlassAppearance } from "../appearance-provider";

interface ToolbarActionsProps {
	onSettings: () => void;
	onSearch?: () => void;
	compactSearch?: boolean;
}

/** One full-bleed group, using the same material and segments as history. */
export function ToolbarActions({
	onSettings,
	onSearch,
	compactSearch = false,
}: ToolbarActionsProps) {
	const { isLiquid, resolvedDark } = useAppearance();
	const { glassParams } = useGlassAppearance();
	const searchButtonRef = useRef<HTMLButtonElement>(null);
	const settingsButtonRef = useRef<HTMLButtonElement>(null);
	const prevCompactSearchRef = useRef(compactSearch);

	// Focus safety on collapse: if focus sits on the search segment when
	// it folds away, land it on Settings (same cluster) — never <body>.
	useEffect(() => {
		const was = prevCompactSearchRef.current;
		prevCompactSearchRef.current = compactSearch;
		if (was && !compactSearch && document.activeElement === searchButtonRef.current) {
			settingsButtonRef.current?.focus({ preventScroll: true });
		}
	}, [compactSearch]);

	const optics = glassLiquidProps(glassParams, "clear");
	const segment = cn(
		"relative h-full hover:bg-transparent active:bg-transparent",
		TOOLBAR.controlWidth,
		isLiquid ? glassForeground() : "text-flat-ink",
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
	// Morph segment sizing: same ink/height as a segment, no fixed width
	// (the morph track owns the footprint). Hover wash rides the loading
	// segment's own utilities since the morph button is a plain button.
	const morphSegment = cn(
		"relative h-full active:bg-transparent",
		TOOLBAR.controlWidth,
		isLiquid
			? `${glassForeground()} hover:bg-foreground/[0.10]`
			: "text-flat-ink hover:bg-[var(--flat-wash-hover)]",
	);
	const buttons = (
		<>
			{onSearch && (
				<MorphSegment
					key="search"
					expanded={compactSearch}
					icon={glyph("search")}
					ariaLabel="Search"
					aria-haspopup="listbox"
					aria-controls="ktab-search-results"
					data-compact-search-control="true"
					onClick={onSearch}
					className={morphSegment}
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
	return isLiquid ? (
		<GlassButtonGroup
			{...groupProps}
			glassVariant="liquid-refract"
			surfaceClassName={glassLensVeil("toolbar", resolvedDark)}
			liquidProps={{
				blur: optics.blur,
				refraction: optics.refraction,
				saturation: optics.saturation,
				brightness: optics.brightness,
				bezel: optics.bezel,
			}}
		>
			{buttons}
		</GlassButtonGroup>
	) : (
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
