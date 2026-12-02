import {
	KtabToolbarIconButton,
	type ToolbarIconButtonProps,
} from "@ktab/ui/product/toolbar-icon-button";
import { useAppearance, useGlassAppearance } from "../appearance-provider";

type OwnProps = Omit<
	ToolbarIconButtonProps,
	"isLiquid" | "resolvedDark" | "glassParams"
>;

/** Store adapter for the shared toolbar control. */
export function ToolbarIconButton(props: OwnProps) {
	const { isLiquid, resolvedDark } = useAppearance();
	const { glassParams } = useGlassAppearance();
	return (
		<KtabToolbarIconButton
			{...props}
			isLiquid={isLiquid}
			resolvedDark={resolvedDark}
			glassParams={glassParams}
		/>
	);
}
