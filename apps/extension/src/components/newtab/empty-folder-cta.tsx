import { Button as MotionButton } from "@ktab/ui/components/motion/button/base";
import { LiquidGlass } from "@ktab/ui/components/liquid-glass";
import { Icon } from "@ktab/ui/icons/icon";
import {
	glassFocusRing,
	glassForeground,
	glassLensVeil,
	glassLiquidProps,
} from "@ktab/ui/product/glass";
import { cn } from "../../lib/utils";
import { useAppearance, useGlassAppearance } from "./appearance-provider";

interface EmptyFolderCtaProps {
	/** Opens the existing add-link flow — the only path this state offers. */
	onAdd: () => void;
}

/**
 * An empty folder shows exactly one action: the CTA into the add-link flow.
 * No welcome copy, no suggested shortcuts — the button is the same entry the
 * toolbar and context menu already use, so there is no second path.
 */
export function EmptyFolderCta({ onAdd }: EmptyFolderCtaProps) {
	const { isLiquid, resolvedDark } = useAppearance();
	const { glassParams } = useGlassAppearance();
	const optics = glassLiquidProps(glassParams, "clear");

	const button = (
		<MotionButton
			type="button"
			onClick={onAdd}
			variant="ghost"
			size="md"
			ripple={!isLiquid}
			className={cn(
				"squircle inline-flex h-10 items-center gap-2 rounded-xl px-4 font-medium text-[12px] transition-[background-color,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
				glassFocusRing(isLiquid),
				isLiquid
					? cn(
							"border-0 bg-transparent hover:bg-foreground/[0.10]",
							glassForeground(),
						)
					: cn("border-border/70 bg-background/75 text-flat-ink"),
			)}
		>
			<Icon name="plus" size={14} aria-hidden="true" />
			Add a link
		</MotionButton>
	);

	return (
		<div className="flex justify-center px-6 pt-8 pb-20">
			{isLiquid ? (
				<LiquidGlass
					data-glass-variant="liquid-refract"
					blur={optics.blur}
					refract
					refraction={optics.refraction}
					saturation={optics.saturation}
					brightness={optics.brightness}
					bezel={optics.bezel}
					shape="toolbarControl"
					className={glassLensVeil("hero", resolvedDark)}
				>
					{button}
				</LiquidGlass>
			) : (
				<>{button}</>
			)}
		</div>
	);
}
