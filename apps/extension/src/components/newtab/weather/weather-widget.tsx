import { Icon } from "@ktab/ui/icons/icon";
import { motion } from "motion/react";
import {
	type KeyboardEvent,
	type MouseEvent,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import {
	describeWeatherCondition,
	weatherLocationKey,
} from "../../../lib/weather-conditions";
import {
	shortWeatherCity,
	weatherCardState,
} from "../../../lib/weather-display";
import { resolveWeatherLocation } from "../../../lib/weather-location";
import { subscribeWidgetAction } from "../../../lib/widget-actions";
import { useSetupStore } from "../../../stores/setup-store";
import { useWeatherRuntimeStore } from "../../../stores/weather-runtime-store";
import type {
	WeatherDay,
	WeatherReading,
	WeatherSettings,
} from "../../../types";
import { WidgetSurface } from "../widgets/widget-surface";
import {
	useWeatherMotionAllowed,
	WeatherPauseButton,
	WeatherRefreshButton,
} from "./weather-actions";
import { WeatherIcon } from "./weather-icon";

// Width of the floating forecast card; matches the expanded widget width.
const FLOATING_WIDTH = 356;
const VIEWPORT_MARGIN = 16;

// A faint wash that crossfades with the selected day's condition.
const CONDITION_WASH: Record<string, string> = {
	clear: "rgb(255 255 255 / 3%)",
	clouds: "rgb(214 228 242 / 7%)",
	fog: "rgb(224 234 240 / 8%)",
	rain: "rgb(120 170 220 / 12%)",
	snow: "rgb(232 246 255 / 12%)",
	storm: "rgb(164 142 212 / 14%)",
	wind: "rgb(184 208 228 / 8%)",
};

function weatherLocale(): string {
	return typeof navigator !== "undefined" && navigator.language
		? navigator.language
		: "en";
}

function formatTemperature(value: number | null | undefined, locale: string) {
	return typeof value === "number"
		? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)
		: "–";
}

function parseWeatherDate(date: string | null | undefined): Date | null {
	if (!date) return null;
	const parsed = new Date(`${date.slice(0, 10)}T12:00:00`);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatForecastDate(
	date: string | null | undefined,
	index: number,
	locale: string,
): string {
	const parsed = parseWeatherDate(date);
	if (!parsed) return "";
	return new Intl.DateTimeFormat(locale, {
		weekday: index === 0 ? "long" : "short",
		month: "short",
		day: "numeric",
	}).format(parsed);
}

function formatWeekday(date: string, index: number, locale: string) {
	if (index === 0) return "Today";
	const parsed = parseWeatherDate(date);
	return parsed
		? new Intl.DateTimeFormat(locale, { weekday: "short" }).format(parsed)
		: "–";
}

export function WeatherWidget() {
	const weather = useSetupStore((state) => state.settings.weather);
	useEffect(() => {
		if (!weather.enabled) return;
		return subscribeWidgetAction("weather", "refresh", () =>
			useWeatherRuntimeStore.getState().requestRefresh(),
		);
	}, [weather.enabled]);
	const location = resolveWeatherLocation(weather);
	const locationKey = weatherLocationKey(location.latitude, location.longitude);
	const reading = useWeatherRuntimeStore((state) =>
		state.locationKey === locationKey ? state.reading : null,
	);
	const status = useWeatherRuntimeStore((state) =>
		state.locationKey === locationKey ? state.status : "loading",
	);
	const error = useWeatherRuntimeStore((state) =>
		state.locationKey === locationKey ? state.error : null,
	);
	return (
		<WeatherWidgetView
			weather={weather}
			reading={reading}
			status={status}
			error={error}
		/>
	);
}

export function WeatherWidgetView({
	weather,
	reading,
	status,
	error,
}: {
	weather: WeatherSettings;
	reading: WeatherReading | null;
	status: "idle" | "loading" | "ready" | "refreshing" | "error";
	error: string | null;
}) {
	const canAnimate = useWeatherMotionAllowed();
	const [now, setNow] = useState(() => new Date());
	const [floating, setFloating] = useState(false);
	const [shift, setShift] = useState(0);
	const [selectedDate, setSelectedDate] = useState<string | null>(null);
	const anchorRef = useRef<HTMLDivElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const restoreFocusRef = useRef(false);

	useEffect(() => {
		const timer = window.setInterval(() => setNow(new Date()), 60_000);
		return () => window.clearInterval(timer);
	}, []);

	const closeFloating = () => {
		setSelectedDate(null);
		restoreFocusRef.current = true;
		setFloating(false);
	};

	// Keep the floating card anchored to the widget without pushing the layout.
	useLayoutEffect(() => {
		const anchor = anchorRef.current;
		if (!floating || !anchor) {
			setShift(0);
			return;
		}
		const { left } = anchor.getBoundingClientRect();
		const overflow =
			left + FLOATING_WIDTH - (window.innerWidth - VIEWPORT_MARGIN);
		setShift(
			overflow > 0
				? -Math.min(overflow, Math.max(0, left - VIEWPORT_MARGIN))
				: 0,
		);
	}, [floating]);

	useEffect(() => {
		if (!floating) return;
		panelRef.current?.focus({ preventScroll: true });
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as Node | null;
			if (
				target &&
				(panelRef.current?.contains(target) ||
					anchorRef.current?.contains(target))
			) {
				return;
			}
			setSelectedDate(null);
			setFloating(false);
		};
		const onKeyDown = (event: globalThis.KeyboardEvent) => {
			if (event.key !== "Escape") return;
			restoreFocusRef.current = true;
			setSelectedDate(null);
			setFloating(false);
		};
		window.addEventListener("pointerdown", onPointerDown);
		window.addEventListener("keydown", onKeyDown);
		return () => {
			window.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [floating]);

	useEffect(() => {
		if (floating || !restoreFocusRef.current) return;
		restoreFocusRef.current = false;
		anchorRef.current
			?.querySelector<HTMLElement>('[role="button"]')
			?.focus({ preventScroll: true });
	}, [floating]);

	const locale = weatherLocale();
	const currentCondition = reading
		? describeWeatherCondition(reading.weatherCode, reading.isDay, locale)
		: null;
	if (
		!weather.enabled ||
		(weather.display !== "compact" &&
			weather.display !== "expanded" &&
			weather.display !== "widget")
	) {
		return null;
	}
	const location = resolveWeatherLocation(weather);
	const expanded =
		weather.display === "expanded" || weather.display === "widget";
	const days = reading?.daily ?? [];
	const card = weatherCardState(reading, selectedDate, locale, now);
	const { condition, atmosphere, selectedDay, selectedIsToday } = card;
	const secondaryInk = "dashboard-widget-muted";
	const showPause =
		weather.dynamicAtmosphere && currentCondition?.atmosphere && canAnimate;

	const toggleFloating = (event: MouseEvent<HTMLElement>) => {
		if ((event.target as HTMLElement).closest("button")) return;
		if (floating) {
			closeFloating();
			return;
		}
		setFloating(true);
	};
	const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.target !== event.currentTarget) return;
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		if (floating) closeFloating();
		else setFloating(true);
	};

	const forecastCard = (isFloating: boolean) => {
		const renderDay = (day: WeatherDay, index: number) => {
			const dayCondition = describeWeatherCondition(
				day.weatherCode,
				true,
				locale,
			);
			const isSelected = selectedIsToday
				? index === 0
				: day.date === selectedDay?.date;
			const dayLabel = formatWeekday(day.date, index, locale);
			const high = formatTemperature(day.highC, locale);
			const low = formatTemperature(day.lowC, locale);
			return (
				<button
					key={day.date}
					type="button"
					aria-label={`${dayLabel}: ${dayCondition.label}, high ${high} degrees, low ${low} degrees`}
					aria-pressed={isSelected}
					title={`${dayLabel} · ${dayCondition.label}`}
					onClick={() => setSelectedDate(index === 0 ? null : day.date)}
					className={
						isFloating
							? `flex min-h-[78px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition-colors duration-200 motion-reduce:transition-none ${isSelected ? "bg-current/16 ring-1 ring-current/25" : "hover:bg-current/8 focus-visible:bg-current/10"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/45`
							: `grid min-h-[48px] min-w-0 grid-rows-[11px_18px_11px] place-items-center rounded-lg px-0.5 text-center transition-colors duration-200 motion-reduce:transition-none ${isSelected ? "bg-current/12 ring-1 ring-current/30" : "hover:bg-current/8 focus-visible:bg-current/10"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/45`
					}
				>
					<span
						className={
							isFloating
								? `max-w-full truncate text-[12px] leading-none ${isSelected ? "font-semibold" : "opacity-75"}`
								: "max-w-full truncate text-[9px] leading-none opacity-75"
						}
					>
						{dayLabel}
					</span>
					<WeatherIcon icon={dayCondition.icon} size={isFloating ? 24 : 16} />
					{isFloating ? (
						<>
							<span className="font-medium text-[13px] tabular-nums leading-none">
								{high}°
							</span>
							<span
								className={`text-[11px] tabular-nums leading-none ${secondaryInk}`}
							>
								{low}°
							</span>
						</>
					) : (
						<span className="whitespace-nowrap text-[9px] tabular-nums leading-none">
							{low}° · {high}°
						</span>
					)}
				</button>
			);
		};
		const emptyForecast = (
			<p className={`py-1 text-[11px] ${secondaryInk}`}>
				{error ? "Forecast unavailable" : "Loading forecast…"}
				{error ? <WeatherRefreshButton insideSurface /> : null}
			</p>
		);

		if (isFloating) {
			return (
				<div className="relative z-10 flex h-full min-h-0 flex-col gap-3">
					<div className="flex min-w-0 items-start justify-between gap-2">
						<div className="min-w-0">
							<p className="truncate font-semibold text-[22px] leading-tight">
								{shortWeatherCity(location.place)}
							</p>
							<p className={`mt-0.5 text-[13px] leading-none ${secondaryInk}`}>
								{formatForecastDate(card.date, card.dateIndex, locale)}
							</p>
						</div>
						<button
							type="button"
							aria-label="Close forecast"
							onClick={closeFloating}
							className="grid size-7 shrink-0 place-items-center rounded-full bg-current/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/40"
						>
							<Icon name="x" size={14} aria-hidden="true" />
						</button>
					</div>
					<motion.div
						key={selectedDay?.date ?? "current"}
						initial={canAnimate ? { opacity: 0, y: 4 } : false}
						animate={{ opacity: 1, y: 0 }}
						transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
						className="flex flex-1 items-center justify-between gap-3"
					>
						<div className="min-w-0">
							<p className="font-light text-[84px] leading-[0.84] tracking-[-0.07em]">
								{formatTemperature(card.temperature, locale)}°
							</p>
							<div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[15px] leading-tight">
								<span className="font-medium">
									{condition?.label ??
										(error ? "Forecast unavailable" : "Loading forecast…")}
								</span>
								<span className={`text-[13px] ${secondaryInk}`}>
									H {formatTemperature(card.high, locale)}° &nbsp; L{" "}
									{formatTemperature(card.low, locale)}°
								</span>
							</div>
						</div>
						<div className="grid size-[84px] shrink-0 place-items-center">
							{condition ? (
								<WeatherIcon icon={condition.icon} size={76} />
							) : (
								<Icon name="sun-moon" size={64} aria-hidden="true" />
							)}
						</div>
					</motion.div>
					<div className="rounded-2xl bg-current/[0.08] p-1.5 ring-1 ring-current/10">
						{days.length === 0 ? (
							emptyForecast
						) : (
							<div className="grid grid-cols-5 gap-1">
								{days.slice(0, 5).map(renderDay)}
							</div>
						)}
					</div>
				</div>
			);
		}

		return (
			<div className="relative z-10 flex h-full min-h-0 flex-col gap-1">
				<div className="flex min-w-0 items-center justify-between gap-2">
					<p className="max-w-[185px] truncate font-semibold text-[13px] leading-tight">
						{shortWeatherCity(location.place)}
					</p>
					<span
						className={`shrink-0 truncate text-[10px] leading-none ${secondaryInk}`}
					>
						{formatForecastDate(card.date, card.dateIndex, locale)}
					</span>
				</div>
				<motion.div
					key={selectedDay?.date ?? "current"}
					initial={canAnimate ? { opacity: 0, y: 3 } : false}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
					className="flex min-h-0 flex-1 items-center justify-between gap-2"
				>
					<div className="flex min-w-0 flex-col justify-center">
						<div className="flex items-start gap-1">
							<p className="font-light text-[40px] leading-[0.92] tracking-[-0.04em]">
								{formatTemperature(card.temperature, locale)}°
							</p>
							<span
								className={`mt-1.5 text-[9px] leading-none ${secondaryInk}`}
							>
								{selectedIsToday ? "Now" : "High"}
							</span>
						</div>
						<p
							className="mt-0.5 max-w-[205px] truncate text-[11px] leading-tight"
							title={error ?? condition?.label ?? undefined}
						>
							{condition?.label ??
								(error ? "Forecast unavailable" : "Loading forecast…")}
						</p>
						<p className={`mt-1 text-[10px] leading-none ${secondaryInk}`}>
							H {formatTemperature(card.high, locale)}° L{" "}
							{formatTemperature(card.low, locale)}°
						</p>
					</div>
					<div className="grid size-[62px] shrink-0 place-items-center">
						{condition ? (
							<WeatherIcon icon={condition.icon} size={54} />
						) : (
							<Icon name="sun-moon" size={48} aria-hidden="true" />
						)}
					</div>
				</motion.div>
				<div className="border-current/15 border-t pt-1.5">
					{days.length === 0 ? (
						emptyForecast
					) : (
						<div className="grid grid-cols-7 gap-0.5">
							{days.slice(0, 7).map(renderDay)}
						</div>
					)}
				</div>
			</div>
		);
	};

	return (
		<div ref={anchorRef} className="relative flex shrink-0">
			<div inert={floating} className={floating ? "invisible" : undefined}>
				<WidgetSurface
					name="weather"
					size={expanded ? "expanded" : "compact"}
					appearance={weather.appearance ?? "flat"}
					data-time={atmosphere.time}
					data-condition={atmosphere.condition}
					className={`relative p-3 ${expanded ? "transition-[background-color,background-image] duration-500 motion-reduce:transition-none" : ""}`}
					role="button"
					tabIndex={0}
					aria-expanded={floating}
					aria-label="Show 7-day forecast"
					onClick={toggleFloating}
					onKeyDown={handleKeyDown}
				>
					{expanded ? (
						forecastCard(false)
					) : (
						<div className="relative z-10 h-full min-h-0">
							<div className="absolute top-0 right-0 grid size-[58px] place-items-center">
								{currentCondition ? (
									<WeatherIcon icon={currentCondition.icon} size={58} />
								) : (
									<Icon name="sun-moon" size={52} aria-hidden="true" />
								)}
							</div>
							<div className="absolute right-0 bottom-0 left-0 flex max-w-[136px] flex-col items-start gap-1">
								<p className="font-semibold text-[43px] leading-[0.9] tracking-[-0.035em]">
									{reading
										? `${formatTemperature(reading.temperatureC, locale)}°`
										: "–°"}
								</p>
								<p
									className="line-clamp-2 text-[13px] leading-[1.15]"
									title={error ?? currentCondition?.label ?? undefined}
								>
									{currentCondition?.label ??
										(error ? "Unavailable" : "Loading forecast…")}
								</p>
								<div className="flex min-w-0 max-w-full items-center gap-1 text-[11px] leading-none">
									<Icon name="map-pin" size={14} aria-hidden="true" />
									<span className="truncate">
										{shortWeatherCity(location.place)}
									</span>
								</div>
							</div>
							{error || showPause ? (
								<div className="absolute top-0 left-0 flex items-center gap-1">
									{error ? <WeatherRefreshButton insideSurface /> : null}
									{showPause ? <WeatherPauseButton insideSurface /> : null}
								</div>
							) : null}
						</div>
					)}
					<span className="sr-only" role="status">
						{status === "loading"
							? "Loading weather forecast."
							: status === "refreshing"
								? "Refreshing weather."
								: status === "error"
									? (error ?? "Weather forecast unavailable.")
									: ""}
					</span>
				</WidgetSurface>
			</div>
			{floating ? (
				<motion.div
					ref={panelRef}
					role="dialog"
					aria-label="7-day forecast"
					tabIndex={-1}
					onPointerDown={(event) => event.stopPropagation()}
					initial={canAnimate ? { opacity: 0, scale: 0.96 } : false}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
					style={{ x: shift }}
					className="absolute top-0 left-0 z-50 origin-top-left outline-none"
				>
					<WidgetSurface
						name="weather"
						size="tall"
						appearance={weather.appearance ?? "flat"}
						data-time={atmosphere.time}
						data-condition={atmosphere.condition}
						className="relative min-h-[340px] p-5 transition-[background-color,background-image] duration-500 motion-reduce:transition-none"
					>
						<motion.div
							key={`${atmosphere.time}-${atmosphere.condition}`}
							aria-hidden="true"
							initial={canAnimate ? { opacity: 0 } : false}
							animate={{ opacity: 1 }}
							transition={{ duration: 0.35, ease: "easeOut" }}
							className="pointer-events-none absolute inset-0"
							style={{ background: CONDITION_WASH[atmosphere.condition] }}
						/>
						{forecastCard(true)}
					</WidgetSurface>
				</motion.div>
			) : null}
		</div>
	);
}
