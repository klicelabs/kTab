import { useReducedMotion } from "motion/react";
import { useSetupStore } from "../../../stores/setup-store";
import { useWeatherRuntimeStore } from "../../../stores/weather-runtime-store";
import { ToolbarIconButton } from "../toolbar/toolbar-icon-button";

export function useWeatherMotionAllowed() {
	return useReducedMotion() === false;
}

export function WeatherRefreshButton({
	insideSurface = false,
}: {
	insideSurface?: boolean;
}) {
	const requestRefresh = useWeatherRuntimeStore(
		(state) => state.requestRefresh,
	);
	const place = useSetupStore((state) => state.settings.weather.place);
	return (
		<ToolbarIconButton
			icon="refresh"
			label={`Refresh weather${place ? ` for ${place}` : ""}`}
			onClick={requestRefresh}
			insideSurface={insideSurface}
		/>
	);
}
