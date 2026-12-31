"use client";

import { Switch as BaseSwitch } from "@ktab/ui/components/switch";
import { GlassSwitch } from "@ktab/ui/product/liquid-components";
import type { ComponentProps, CSSProperties } from "react";
import { useAppearance } from "../../appearance-provider";

type BaseSwitchProps = ComponentProps<typeof BaseSwitch>;
export type SettingsSwitchProps = Omit<
	BaseSwitchProps,
	"className" | "checked" | "defaultChecked" | "onCheckedChange"
> & {
	className?: string;
	checked?: boolean;
	defaultChecked?: boolean;
	onCheckedChange?: (checked: boolean) => void;
};

// kTab's 36x20 pill (the Base UI Switch geometry) expressed through the lib's
// own CSS variables so the lib switch's drag travel is computed from the same
// numbers it paints.
const LIQUID_SWITCH_STYLE = {
	"--lg-switch-width": "36px",
	"--lg-switch-height": "20px",
	"--lg-switch-thumb-width": "16px",
	"--lg-switch-inset": "2px",
	// Theme-aware track: the lib default uses light-dark(), which follows the
	// CSS color-scheme property (not our .dark class), so a Dark window would
	// otherwise paint the light off-track. currentColor tracks the settings
	// ink ladder; the on-face follows the user's accent (Appearance).
	"--lg-switch-off": "color-mix(in srgb, currentColor 18%, transparent)",
	"--lg-switch-on": "var(--ktab-accent)",
} as CSSProperties;

/**
 * Settings toggle. Glass uses the lib's GlassSwitch (glass thumb lens that
 * springs between sides and can be dragged); Flat keeps the calm Base UI
 * Switch so Flat stays a pure CSS surface with no lib surface at all.
 */
export function Switch({
	className,
	checked,
	defaultChecked,
	onCheckedChange,
	...props
}: SettingsSwitchProps) {
	const { isLiquid } = useAppearance();
	if (isLiquid) {
		return (
			<GlassSwitch
				{...(props as ComponentProps<typeof GlassSwitch>)}
				checked={checked}
				defaultChecked={defaultChecked}
				onCheckedChange={onCheckedChange}
				className={className}
				style={LIQUID_SWITCH_STYLE}
			/>
		);
	}
	return (
		<BaseSwitch
			{...props}
			className={className}
			checked={checked}
			defaultChecked={defaultChecked}
			onCheckedChange={onCheckedChange}
		/>
	);
}
