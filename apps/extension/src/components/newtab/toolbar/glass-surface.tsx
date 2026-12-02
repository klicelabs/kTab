import {
	KtabGlassSurface,
	type KtabGlassSurfaceProps,
} from "@ktab/ui/product/glass-surface";
import type { WidgetAppearance } from "../../../types";
import { useAppearance, useGlassAppearance } from "../appearance-provider";

/**
 * Store adapter for the shared `KtabGlassSurface`.
 *
 * The extension owns appearance state; `@ktab/ui` owns the material geometry.
 * This is the only place that translates one into the other, so the landing
 * page can render the same primitive with its own theme props.
 */
type GlassSurfaceProps = Omit<KtabGlassSurfaceProps, keyof KtabGlassAppearance> & {
	appearanceOverride?: WidgetAppearance;
};

type KtabGlassAppearance = {
	isLiquid: boolean;
	resolvedDark: boolean;
	prefersContrastMore: boolean;
	cornerScale: number;
	glassParams?: ReturnType<typeof useGlassAppearance>["glassParams"];
};

export function GlassSurface(props: GlassSurfaceProps) {
	const {
		isLiquid,
		resolvedDark,
		prefersContrastMore,
		cornerScale,
	} = useAppearance();
	const { glassParams } = useGlassAppearance();
	return (
		<KtabGlassSurface
			{...props}
			isLiquid={isLiquid}
			resolvedDark={resolvedDark}
			prefersContrastMore={prefersContrastMore}
			cornerScale={cornerScale}
			glassParams={glassParams}
		/>
	);
}

export const KtabGlassSurfaceAlias = GlassSurface;
