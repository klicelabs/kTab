import type { WeatherDay, WeatherHour, WeatherReading } from "../types";
import {
	describeWeatherCondition,
	type WeatherCondition,
} from "./weather-conditions";

export type WeatherTimeTone = "night" | "dawn" | "day" | "sunset";
export type WeatherConditionTone =
	| "clear"
	| "clouds"
	| "fog"
	| "rain"
	| "snow"
	| "storm"
	| "wind";

export interface WeatherAtmosphere {
	time: WeatherTimeTone;
	condition: WeatherConditionTone;
}

export function weatherConditionAtmosphere(
	code: number,
	windSpeedKmh?: number | null,
): WeatherConditionTone {
	return code >= 95
		? "storm"
		: code >= 71 && code <= 86
			? "snow"
			: code >= 51 && code <= 82
				? "rain"
				: code === 45 || code === 48
					? "fog"
					: (windSpeedKmh ?? 0) >= 35
						? "wind"
						: code >= 1 && code <= 3
							? "clouds"
							: "clear";
}

function localParts(
	date: Date,
	timezone?: string | null,
): Record<string, string> {
	const formatter = new Intl.DateTimeFormat("en-US", {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
		...(timezone ? { timeZone: timezone } : {}),
	});
	return Object.fromEntries(
		formatter.formatToParts(date).map(({ type, value }) => [type, value]),
	);
}

function localMinutes(date: Date, timezone?: string | null): number {
	const parts = localParts(date, timezone);
	return Number(parts.hour) * 60 + Number(parts.minute);
}

function clockMinutes(value: string | null | undefined): number | null {
	if (!value) return null;
	const match = value.match(/(?:T|^)(\d{2}):(\d{2})/);
	if (!match) return null;
	const hours = Number(match[1]);
	const minutes = Number(match[2]);
	return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

function clockDistance(first: number, second: number): number {
	const distance = Math.abs(first - second);
	return Math.min(distance, 1440 - distance);
}

export function weatherAtmosphere(
	reading: WeatherReading,
	now = new Date(),
): WeatherAtmosphere {
	const current = localMinutes(now, reading.timezone);
	const sunrise = clockMinutes(reading.sunrise);
	const sunset = clockMinutes(reading.sunset);
	const time: WeatherTimeTone =
		sunrise !== null && clockDistance(current, sunrise) <= 70
			? "dawn"
			: sunset !== null && clockDistance(current, sunset) <= 80
				? "sunset"
				: reading.isDay
					? "day"
					: "night";
	return {
		time,
		condition: weatherConditionAtmosphere(
			reading.weatherCode,
			reading.windSpeedKmh,
		),
	};
}

export interface WeatherCardState {
	condition: WeatherCondition | null;
	temperature: number | null | undefined;
	high: number | null | undefined;
	low: number | null | undefined;
	date: string | null | undefined;
	dateIndex: number;
	atmosphere: WeatherAtmosphere;
	selectedDay: WeatherDay | null;
	selectedIsToday: boolean;
}

/** Derives everything the forecast card shows from the current reading and the selected day. */
export function weatherCardState(
	reading: WeatherReading | null,
	selectedDate: string | null,
	locale: string,
	now: Date,
): WeatherCardState {
	const days = reading?.daily ?? [];
	const selectedIndex = selectedDate
		? days.findIndex((day) => day.date === selectedDate)
		: -1;
	const selectedDay = selectedIndex >= 0 ? days[selectedIndex] : null;
	const selectedIsToday = !selectedDay || selectedIndex === 0;
	const condition = selectedIsToday
		? reading
			? describeWeatherCondition(reading.weatherCode, reading.isDay, locale)
			: null
		: describeWeatherCondition(selectedDay.weatherCode, true, locale);
	const currentAtmosphere: WeatherAtmosphere = reading
		? weatherAtmosphere(reading, now)
		: { time: "day", condition: "clear" };
	const atmosphere =
		reading && selectedDay && !selectedIsToday
			? {
					time: "day" as const,
					condition: weatherConditionAtmosphere(
						selectedDay.weatherCode,
						reading.windSpeedKmh,
					),
				}
			: currentAtmosphere;
	return {
		condition,
		temperature: selectedIsToday ? reading?.temperatureC : selectedDay?.highC,
		high: selectedDay?.highC ?? reading?.highC,
		low: selectedDay?.lowC ?? reading?.lowC,
		date: selectedDay?.date ?? days[0]?.date ?? reading?.currentTime,
		dateIndex: selectedDay ? selectedIndex : 0,
		atmosphere,
		selectedDay,
		selectedIsToday,
	};
}

function timeKey(date: Date, timezone?: string | null): string {
	const parts = localParts(date, timezone);
	return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:00`;
}

export function upcomingWeatherHours(
	reading: WeatherReading,
	count = 5,
	now = new Date(),
): WeatherHour[] {
	const hourly = reading.hourly ?? [];
	if (hourly.length === 0) return [];
	const nextHour = timeKey(
		new Date(now.getTime() + 60 * 60 * 1000),
		reading.timezone,
	);
	const future = hourly.filter((hour) => hour.time >= nextHour);
	return (future.length > 0 ? future : hourly).slice(0, count);
}

export function nextSunEvent(
	reading: WeatherReading,
	now = new Date(),
): { label: "Sunrise" | "Sunset"; time: string; temperatureC: number } | null {
	const sunriseMinutes = clockMinutes(reading.sunrise);
	const sunsetMinutes = clockMinutes(reading.sunset);
	if (sunriseMinutes === null && sunsetMinutes === null) return null;
	const current = localMinutes(now, reading.timezone);
	const sunriseIsNext =
		sunriseMinutes !== null &&
		(sunsetMinutes === null ||
			(current < sunriseMinutes && current < sunsetMinutes) ||
			current >= sunsetMinutes);
	const value = sunriseIsNext ? reading.sunrise : reading.sunset;
	if (!value) return null;
	const time = value.match(/(?:T|^)(\d{2}:\d{2})/)?.[1];
	if (!time) return null;
	const hourly = reading.hourly ?? [];
	const closest = hourly.reduce<WeatherHour | null>((best, hour) => {
		const minutes = clockMinutes(hour.time);
		if (minutes === null) return best;
		if (!best) return hour;
		const bestMinutes = clockMinutes(best.time) ?? 0;
		return clockDistance(
			minutes,
			sunriseIsNext ? (sunriseMinutes ?? 0) : (sunsetMinutes ?? 0),
		) <
			clockDistance(
				bestMinutes,
				sunriseIsNext ? (sunriseMinutes ?? 0) : (sunsetMinutes ?? 0),
			)
			? hour
			: best;
	}, null);
	return {
		label: sunriseIsNext ? "Sunrise" : "Sunset",
		time,
		temperatureC: closest?.temperatureC ?? reading.temperatureC,
	};
}

export function shortWeatherCity(place: string): string {
	return place.split(",")[0]?.trim() || place.trim();
}
