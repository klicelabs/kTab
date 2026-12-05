import { afterEach, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { WeatherEnabledSwitch } from "../src/components/newtab/settings/panes/weather-settings";
import { WeatherIcon } from "../src/components/newtab/weather/weather-icon";
import { WeatherWidgetView } from "../src/components/newtab/weather/weather-widget";
import { DEFAULT_SETUP } from "../src/lib/constants";
import { useSetupStore } from "../src/stores/setup-store";

const originalWeather = structuredClone(
	useSetupStore.getState().settings.weather,
);

afterEach(() => {
	useSetupStore.setState((state) => ({
		settings: { ...state.settings, weather: structuredClone(originalWeather) },
	}));
});

test("renders the weather preference with an accessible off-state switch", () => {
	const markup = renderToStaticMarkup(
		<WeatherEnabledSwitch enabled={false} onChange={() => undefined} />,
	);
	expect(markup).toContain('aria-label="Show weather"');
	expect(markup).toContain('aria-checked="false"');
});

test("renders the expanded forecast card without provider branding", () => {
	const latitude = -22.92;
	const longitude = -42.51;
	const markup = renderToStaticMarkup(
		<WeatherWidgetView
			weather={{
				enabled: true,
				display: "expanded",
				appearance: "flat",
				place: "Saquarema, Brazil",
				latitude,
				longitude,
				dynamicAtmosphere: false,
			}}
			reading={{
				temperatureC: 26,
				weatherCode: 0,
				isDay: true,
				highC: 29,
				lowC: 21,
				sunrise: "2026-11-12T05:54",
				sunset: "2026-11-12T18:12",
				hourly: [],
			}}
			status="ready"
			error={null}
		/>,
	);
	expect(markup).toContain("Saquarema");
	expect(markup).toContain("26°");
	expect(markup).not.toContain("Open-Meteo");
	expect(markup).toContain('data-widget-size="expanded"');
	expect(markup).toContain('data-widget-appearance="flat"');
	expect(markup).toContain("H 29° L 21°");
	expect(markup).toContain('alt=""');
});

test("renders compact weather with the selected material", () => {
	const markup = renderToStaticMarkup(
		<WeatherWidgetView
			weather={{
				enabled: true,
				display: "compact",
				appearance: "glass",
				place: "Cupertino, California, United States",
				latitude: 37.32,
				longitude: -122.03,
				dynamicAtmosphere: false,
			}}
			reading={{ temperatureC: 14, weatherCode: 0, isDay: true }}
			status="ready"
			error={null}
		/>,
	);
	expect(markup).toContain('data-widget-size="compact"');
	expect(markup).toContain('data-widget-appearance="glass"');
	expect(markup).toContain("Cupertino");
	expect(markup).toContain("14°");
});

test("renders weather artwork at stable dimensions without exposing decorative alt text", () => {
	const markup = renderToStaticMarkup(<WeatherIcon icon="snow" size={56} />);
	expect(markup).toContain('alt=""');
	expect(markup).toContain('aria-hidden="true"');
	expect(markup).toContain('width="56"');
	expect(markup).toContain('height="56"');
});

test("defaults weather to the compact first-run card", () => {
	expect(DEFAULT_SETUP.settings.weather.display).toBe("compact");
	expect(DEFAULT_SETUP.settings.weather.enabled).toBe(true);
});

test("renders a loading card with the fallback city when no location is saved", () => {
	const markup = renderToStaticMarkup(
		<WeatherWidgetView
			weather={{
				enabled: true,
				display: "expanded",
				appearance: "flat",
				place: "",
				latitude: null,
				longitude: null,
				dynamicAtmosphere: false,
			}}
			reading={null}
			status="idle"
			error={null}
		/>,
	);

	expect(markup).toContain("São Paulo");
	expect(markup).toContain("Loading forecast…");
	expect(markup).toContain('data-widget-size="expanded"');
});

test("offers an accessible retry action when the expanded forecast fails", () => {
	const markup = renderToStaticMarkup(
		<WeatherWidgetView
			weather={{
				enabled: true,
				display: "expanded",
				appearance: "flat",
				place: "São Paulo",
				latitude: -23.5505,
				longitude: -46.6333,
				dynamicAtmosphere: false,
			}}
			reading={null}
			status="error"
			error="Network unavailable"
		/>,
	);

	expect(markup).toContain("Forecast unavailable");
	expect(markup).toContain(
		'aria-label="Refresh weather for São Paulo, Brazil"',
	);
});

const forecastReading = {
	temperatureC: 4,
	weatherCode: 3,
	isDay: false,
	highC: 11,
	lowC: 3,
	hourly: [
		{ time: "2026-11-12T05:00", temperatureC: 3, weatherCode: 3, isDay: false },
		{ time: "2026-11-12T06:00", temperatureC: 4, weatherCode: 2, isDay: false },
		{ time: "2026-11-12T07:00", temperatureC: 5, weatherCode: 1, isDay: false },
	],
	daily: [
		{ date: "2026-11-12", weatherCode: 3, highC: 11, lowC: 3 },
		{ date: "2026-11-13", weatherCode: 61, highC: 13, lowC: 5 },
	],
};

test("the inline expanded card keeps the hourly forecast, not the daily strip", () => {
	const markup = renderToStaticMarkup(
		<WeatherWidgetView
			weather={{
				enabled: true,
				display: "expanded",
				appearance: "flat",
				place: "Seoul",
				latitude: 37.56,
				longitude: 126.97,
				dynamicAtmosphere: true,
			}}
			reading={forecastReading}
			status="ready"
			error={null}
		/>,
	);
	expect(markup).toContain(">05<");
	expect(markup).not.toContain("07:10");
	expect(markup.match(/width="19"/g)?.length).toBe(6);
	expect(markup).not.toContain(
		'aria-label="Today: Overcast, high 11 degrees, low 3 degrees"',
	);
});

test("weather never renders a pause control, expanded or compact", () => {
	for (const display of ["expanded", "compact"] as const) {
		const markup = renderToStaticMarkup(
			<WeatherWidgetView
				weather={{
					enabled: true,
					display,
					appearance: "flat",
					place: "Seoul",
					latitude: 37.56,
					longitude: 126.97,
					dynamicAtmosphere: true,
				}}
				reading={forecastReading}
				status="ready"
				error={null}
			/>,
		);
		expect(markup).not.toContain("Pause weather effects");
		expect(markup).not.toContain("Resume weather effects");
	}
});
