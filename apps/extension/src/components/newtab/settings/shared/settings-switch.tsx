"use client";

import { Switch as BaseSwitch } from "@ktab/ui/components/switch";
import { GlassSwitch } from "@ktab/ui/product/liquid-components";
import type { ComponentProps } from "react";
import { useAppearance } from "../../appearance-provider";

type BaseSwitchProps = ComponentProps<typeof BaseSwitch>;
export type SettingsSwitchProps = Omit<
	BaseSwitchProps,
	"className" | "checked" | "defaultChecked" | "onCheckedChange" | "size"
> & {
	className?: string;
	checked?: boolean;
	defaultChecked?: boolean;
	onCheckedChange?: (checked: boolean) => void;
	size?: "sm" | "default";
};

/**
 * Settings toggle. Glass uses the LIB STANDARD GlassSwitch (`appearance`
 * resolved from the app theme so the library's light-dark() track colors pick
 * the right scheme; its native 54×24 geometry, green on-track and glass thumb
 * are kept untouched). Flat keeps the calm Base UI Switch so Flat stays a pure
 * CSS surface with no lib surface at all.
 */
export function Switch({
	className,
	checked,
	defaultChecked,
	onCheckedChange,
	size,
	...props
}: SettingsSwitchProps) {
	const { isLiquid, resolvedDark } = useAppearance();
	if (isLiquid) {
		return (
			<GlassSwitch
				{...(props as ComponentProps<typeof GlassSwitch>)}
				checked={checked}
				defaultChecked={defaultChecked}
				onCheckedChange={onCheckedChange}
				appearance={resolvedDark ? "dark" : "light"}
			/>
		);
	}
	return (
		<BaseSwitch
			{...props}
			className={className}
			size={size}
			checked={checked}
			defaultChecked={defaultChecked}
			onCheckedChange={onCheckedChange}
		/>
	);
}
