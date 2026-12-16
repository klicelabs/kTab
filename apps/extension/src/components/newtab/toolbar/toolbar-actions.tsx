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
import { EASE_OUT_CSS } from "@ktab/ui/lib/ease";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../../lib/utils";
import { useAppearance, useGlassAppearance } from "../appearance-provider";

/**
 * Compact-search segment materialize timings: in from the top-right
 * anchor (100% 0%) on the panel-spring family below, out by the exact
 * inverse. WAAPI on the segment itself — the ButtonGroup geometry and
 * segment order never change.
 */
const SEARCH_ENTER_MS = 180;
const SEARCH_EXIT_MS = 170;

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
	const reduceMotion = useReducedMotion() ?? false;
	const searchButtonRef = useRef<HTMLButtonElement>(null);
	const settingsButtonRef = useRef<HTMLButtonElement>(null);
	const [searchRendered, setSearchRendered] = useState(compactSearch);
	const searchRenderedRef = useRef(compactSearch);

	useEffect(() => {
		const el = searchButtonRef.current;
		if (reduceMotion) {
			// No travel, no scale: presence is the whole transition.
			searchRenderedRef.current = compactSearch;
			setSearchRendered(compactSearch);
			return;
		}
		if (compactSearch) {
			searchRenderedRef.current = true;
			setSearchRendered(true);
			const frame = requestAnimationFrame(() => {
				searchButtonRef.current?.animate(
					[
						{ transform: "translateY(4px) scale(0.95)", opacity: "0" },
						{ transform: "translateY(0) scale(1)", opacity: "1" },
					],
					{ duration: SEARCH_ENTER_MS, easing: EASE_OUT_CSS, fill: "backwards" },
				);
			});
			return () => cancelAnimationFrame(frame);
		}
		if (!searchRenderedRef.current) return;
		// Exit by the inverse path; focus on the segment lands on Settings
		// (same cluster) before the segment unmounts.
		if (
			searchButtonRef.current &&
			document.activeElement === searchButtonRef.current
		) {
			settingsButtonRef.current?.focus({ preventScroll: true });
		}
		if (!el) {
			searchRenderedRef.current = false;
			setSearchRendered(false);
			return;
		}
		const animation = el.animate(
			[
				{ transform: "translateY(0) scale(1)", opacity: "1" },
				{ transform: "translateY(-4px) scale(0.95)", opacity: "0" },
			],
			{ duration: SEARCH_EXIT_MS, easing: EASE_OUT_CSS, fill: "forwards" },
		);
		animation.onfinish = () => {
			searchRenderedRef.current = false;
			setSearchRendered(false);
		};
		return () => animation.cancel();
	}, [compactSearch, reduceMotion]);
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
	const buttons = (
		<>
			{searchRendered && (
				<Button
					key="search"
					ref={searchButtonRef}
					variant="ghost"
					size="icon"
					disabled={!compactSearch}
					style={{ transformOrigin: "100% 0%" }}
					data-compact-search-control="true"
					aria-label="Search"
					aria-haspopup="listbox"
					aria-controls="ktab-search-results"
					onClick={onSearch}
					className={segment}
				>
					{face}
					{glyph("search")}
				</Button>
			)}
			{searchRendered && (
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
