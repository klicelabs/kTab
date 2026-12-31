import { Icon } from "@ktab/ui/icons/icon";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { AnimatePresence, motion } from "motion/react";
import {
	type KeyboardEvent,
	type MouseEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	describeWeatherCondition,
	weatherLocationKey,
} from "../../../lib/weather-conditions";
import {
	shortWeatherCity,
	upcomingWeatherHours,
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
	WeatherRefreshButton,
} from "./weather-actions";
import { WeatherIcon } from "./weather-icon";

// Width of the floating forecast card; matches the expanded widget width.
const FLOATING_WIDTH = 356;
const VIEWPORT_MARGIN = 16;
// Mirror the widget/tall surface geometry in tokens.css for the spatial morph.
const BASE_HEIGHT = 172;
const BASE_COMPACT_WIDTH = 172;
const FLOATING_HEIGHT = 400;

type MorphOffset = { x: number; y: number };

/** Collapsed panel geometry: keep its centre on the base widget's centre. */
export function weatherMorphGeometry(baseWidth: number, panelWidth: number) {
	const scaleX = panelWidth > 0 ? baseWidth / panelWidth : 1;
	const scaleY = BASE_HEIGHT / FLOATING_HEIGHT;
	return {
		dx: (baseWidth - panelWidth) / 2,
		dy: (BASE_HEIGHT - FLOATING_HEIGHT) / 2,
		scaleX,
		scaleY,
	};
}

/**
 * Translate that puts the forecast panel's centre on the widget's centre,
 * clamped so the card stays inside the viewport. Both morph states use it, so
 * the centre never moves during the animation.
 */
export function weatherViewportOffset(
	anchor: DOMRect,
	panelWidth: number,
	panelHeight: number,
	viewportWidth: number,
	viewportHeight: number,
): MorphOffset {
	const centreX = anchor.left + anchor.width / 2;
	const centreY = anchor.top + anchor.height / 2;
	const clamp = (value: number, min: number, max: number) =>
		max <= min ? min : Math.min(Math.max(value, min), max);
	return {
		x:
			clamp(
				centreX - panelWidth / 2,
				VIEWPORT_MARGIN,
				viewportWidth - VIEWPORT_MARGIN - panelWidth,
			) - anchor.left,
		y:
			clamp(
				centreY - panelHeight / 2,
				VIEWPORT_MARGIN,
				viewportHeight - VIEWPORT_MARGIN - panelHeight,
			) - anchor.top,
	};
}

/** The two morph states share one translate, so scaling grows about one centre. */
export function weatherMorphTransforms(
	offset: MorphOffset,
	scaleX: number,
	scaleY: number,
) {
	const translate = `translate(${offset.x}px, ${offset.y}px)`;
	return {
		collapsed: `${translate} scale(${scaleX}, ${scaleY})`,
		expanded: `${translate} scale(1, 1)`,
	};
}

// The exit curve is the time-reverse of the project's --ease-in-out, so the
// card returns along exactly the path it grew.
const MORPH_EASE = [0.77, 0, 0.175, 1] as const;
const MORPH_EASE_REVERSE = [0.825, 0, 0.23, 1] as const;
const FADE_EASE = [0.23, 1, 0.32, 1] as const;
const FADE_EASE_REVERSE = [0.68, 0, 0.77, 1] as const;
const MORPH_DURATION = 0.26;
const FADE_DURATION = 0.15;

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
	const [morphOffset, setMorphOffset] = useState<MorphOffset | null>(null);
	const viewportWidth =
		typeof window === "undefined" ? Number.POSITIVE_INFINITY : window.innerWidth;
	const panelWidth = Math.min(
		FLOATING_WIDTH,
		viewportWidth - VIEWPORT_MARGIN * 2,
	);
	const [selectedDate, setSelectedDate] = useState<string | null>(null);
	const anchorRef = useRef<HTMLDivElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const restoreFocusRef = useRef(false);
	// Whether a context menu was open when the current press began. A press that
	// only dismisses the menu must not also minimize the floating card.
	const menuOpenOnPressRef = useRef(false);

	useEffect(() => {
		const timer = window.setInterval(() => setNow(new Date()), 60_000);
		return () => window.clearInterval(timer);
	}, []);

	const closeFloating = () => {
		setSelectedDate(null);
		restoreFocusRef.current = true;
		setFloating(false);
	};

	useEffect(() => {
		if (!floating) return;
		panelRef.current?.focus({ preventScroll: true });
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as Element | null;
			// Choosing an item from an open context menu is not a click on the
			// dashboard behind it, so it must not dismiss the floating card.
			if (
				target?.closest?.(
					"[data-context-menu-portal], [data-context-menu-submenu]",
				)
			) {
				return;
			}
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
	// Six consecutive hours: a sunrise/sunset marker would break the sequence.
	const hourly = (reading ? upcomingWeatherHours(reading, 6, now) : []).map(
		(hour) => ({
			key: hour.time,
			label: hour.time.slice(11, 13) || "Now",
			icon: describeWeatherCondition(hour.weatherCode, hour.isDay, locale).icon,
			temperature: hour.temperatureC,
		}),
	);
	while (hourly.length < 6) {
		hourly.push({
			key: `hourly-${hourly.length}`,
			label: "–",
			icon: "clear-day",
			temperature: null,
		});
	}
	const secondaryInk = "dashboard-widget-muted";

	// Measure before opening so the first animation frame already has the
	// final centre; changing it after mount would move the card mid-morph.
	const openFloating = () => {
		const anchor = anchorRef.current;
		setMorphOffset(
			anchor
				? weatherViewportOffset(
						anchor.getBoundingClientRect(),
						panelWidth,
						FLOATING_HEIGHT,
						window.innerWidth,
						window.innerHeight,
					)
				: null,
		);
		setFloating(true);
	};
	const toggleFloating = (event: MouseEvent<HTMLElement>) => {
		if ((event.target as HTMLElement).closest("button")) return;
		if (floating) {
			closeFloating();
			return;
		}
		openFloating();
	};
	const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.target !== event.currentTarget) return;
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		if (floating) closeFloating();
		else openFloating();
	};

	// The panel's own pointerdown runs before the window dismisses an open
	// context menu, so this is the last moment the menu is still in the DOM.
	const noteMenuOnPress = () => {
		menuOpenOnPressRef.current = Boolean(
			document.querySelector("[data-context-menu-portal]"),
		);
	};
	const handlePanelClick = (event: MouseEvent<HTMLElement>) => {
		const dismissedMenu = menuOpenOnPressRef.current;
		menuOpenOnPressRef.current = false;
		// First click after a menu was open belongs to the menu only. Buttons
		// (day tabs, close, refresh) keep their own behavior.
		if (dismissedMenu) return;
		if ((event.target as HTMLElement).closest("button")) return;
		closeFloating();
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
					// No aria-label: the accessible name is the visible day
					// label + temperatures (plus the sr-only description
					// below), so name and visible label cannot drift (axe
					// label-content-name-mismatch).
					aria-pressed={isSelected}
					title={`${dayLabel} · ${dayCondition.label}`}
					onClick={() => setSelectedDate(index === 0 ? null : day.date)}
					className={`flex min-h-[96px] min-w-0 flex-col items-center justify-center gap-1.5 px-1 py-2.5 text-center transition-colors duration-200 motion-reduce:transition-none ${ktabShape("control")} ${isSelected ? "bg-current/16 ring-1 ring-current/25" : "hover:bg-current/8 focus-visible:bg-current/10"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/45`}
				>
					<span
						className={`max-w-full truncate text-[12px] leading-none ${isSelected ? "font-semibold" : "opacity-75"}`}
					>
						{dayLabel}
					</span>
					<WeatherIcon icon={dayCondition.icon} size={26} />
					<span className="font-medium text-[14px] tabular-nums leading-none">
						{high}°
					</span>
					<span
						className={`text-[11px] tabular-nums leading-none ${secondaryInk}`}
					>
						{low}°
					</span>
					<span className="sr-only">
						{dayCondition.label}, high {high} degrees, low {low} degrees
					</span>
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
				<div className="relative z-10 flex h-full min-h-0 flex-col gap-7">
					<div className="flex min-w-0 items-start justify-between gap-3">
						<div className="min-w-0">
							<p className="truncate font-semibold text-[24px] leading-[1.15] tracking-[-0.02em]">
								{shortWeatherCity(location.place)}
							</p>
							<p className={`mt-2 text-[13px] leading-none ${secondaryInk}`}>
								{formatForecastDate(card.date, card.dateIndex, locale)}
							</p>
						</div>
						<button
							type="button"
							aria-label="Close forecast"
							onClick={closeFloating}
							className="grid size-8 shrink-0 place-items-center rounded-full bg-current/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/40"
						>
							<Icon name="x" size={15} aria-hidden="true" />
						</button>
					</div>
					<motion.div
						key={selectedDay?.date ?? "current"}
						initial={canAnimate ? { opacity: 0, y: 4 } : false}
						animate={{ opacity: 1, y: 0 }}
						transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
						className="flex flex-1 items-center justify-between gap-4"
					>
						<div className="flex min-w-0 flex-col items-start">
							<p className="font-light text-[96px] leading-[0.82] tracking-[-0.07em]">
								{formatTemperature(card.temperature, locale)}°
							</p>
							<div className="mt-8 flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
								<span className="font-medium text-[16px] leading-tight">
									{condition?.label ??
										(error ? "Forecast unavailable" : "Loading forecast…")}
								</span>
								<span className={`text-[13px] leading-tight ${secondaryInk}`}>
									H {formatTemperature(card.high, locale)}° &nbsp; L{" "}
									{formatTemperature(card.low, locale)}°
								</span>
							</div>
						</div>
						<div className="grid size-[80px] shrink-0 place-items-center">
							{condition ? (
								<WeatherIcon icon={condition.icon} size={72} />
							) : (
								<Icon name="sun-moon" size={60} aria-hidden="true" />
							)}
						</div>
					</motion.div>
					<div
						className={`relative bg-current/[0.07] p-2.5 ring-1 ring-current/10 ${ktabShape("surface")}`}
					>
						{days.length === 0 ? (
							emptyForecast
						) : (
							<div className="grid grid-cols-5 gap-2">
								{days.slice(0, 5).map(renderDay)}
							</div>
						)}
					</div>
				</div>
			);
		}

		return (
			<div className="relative z-10 grid h-full min-h-0 grid-rows-[1fr_auto] gap-1.5">
				<div className="flex min-h-0 items-start justify-between gap-2 pt-0.5">
					<div className="flex min-w-0 flex-col">
						<p className="max-w-[185px] truncate font-semibold text-[13px] leading-[1.1]">
							{shortWeatherCity(location.place)}
						</p>
						<p className="mt-1 font-light text-[40px] leading-[0.92] tracking-[-0.045em]">
							{reading
								? `${formatTemperature(reading.temperatureC, locale)}°`
								: "–°"}
						</p>
					</div>
					<div className="flex min-w-0 max-w-[148px] flex-col items-end pt-1 text-end">
						{currentCondition ? (
							<WeatherIcon icon={currentCondition.icon} size={25} />
						) : (
							<Icon name="sun-moon" size={23} aria-hidden="true" />
						)}
						<div className="mt-0.5 flex max-w-full items-center justify-end gap-1">
							<p
								className="truncate text-[12px] leading-[1.15]"
								title={error ?? undefined}
							>
								{currentCondition?.label ??
									(error ? "Forecast unavailable" : "Loading forecast…")}
							</p>
							{error ? <WeatherRefreshButton insideSurface /> : null}
						</div>
						<p
							className={`mt-1 whitespace-nowrap text-[11px] leading-none ${secondaryInk}`}
						>
							H {formatTemperature(reading?.highC, locale)}° L{" "}
							{formatTemperature(reading?.lowC, locale)}°
						</p>
					</div>
				</div>
				<div className="grid grid-cols-6 items-end gap-1.5 border-white/15 border-t pt-2.5">
					{hourly.map((hour) => (
						<div
							key={hour.key}
							className="flex min-w-0 flex-col items-center gap-1.5"
						>
							<span
								className="dashboard-widget-muted max-w-full truncate text-[10px] leading-none"
								title={hour.label}
							>
								{hour.label}
							</span>
							<WeatherIcon icon={hour.icon} size={19} />
							<span className="font-medium text-[11px] leading-none">
								{formatTemperature(hour.temperature, locale)}°
							</span>
						</div>
					))}
				</div>
			</div>
		);
	};

	// Both morph states share one centre-aligned translate, so the panel scales
	// out towards all four sides from the widget's centre and back on close.
	const baseWidth = expanded ? panelWidth : BASE_COMPACT_WIDTH;
	const { dx, dy, scaleX, scaleY } = weatherMorphGeometry(baseWidth, panelWidth);
	const { collapsed: collapsedTransform, expanded: expandedTransform } =
		weatherMorphTransforms(morphOffset ?? { x: dx, y: dy }, scaleX, scaleY);

	return (
		<div ref={anchorRef} className="relative flex shrink-0">
			<div
				inert={floating}
				style={{
					opacity: floating ? 0 : 1,
					// Same crossfade in both directions: no delayed reappearance
					// on close, so the return reads as the expand played backwards.
					transition: canAnimate
						? "opacity 150ms var(--ease-out)"
						: "opacity 120ms linear",
				}}
			>
				{/* No aria-label here: the button's name is its visible weather
				    summary, so label and name cannot drift (axe
				    label-content-name-mismatch). */}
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
							{error ? (
								<div className="absolute top-0 left-0">
									<WeatherRefreshButton insideSurface />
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
			<AnimatePresence>
				{floating ? (
					// Pointer presses here must reach the window: the context menu
					// dismisses on an outside pointerdown, while our own handler
					// already ignores presses inside the panel and its anchor. The
					// click handler then minimizes the card, unless that press only
					// dismissed the menu or landed on a button.
					<motion.div
						key="weather-floating"
						ref={panelRef}
						role="dialog"
						aria-label="7-day forecast"
						tabIndex={-1}
						onPointerDown={noteMenuOnPress}
						onClick={handlePanelClick}
						initial={
							canAnimate
								? { opacity: 0, transform: collapsedTransform }
								: { opacity: 0 }
						}
						animate={
							canAnimate
								? { opacity: 1, transform: expandedTransform }
								: { opacity: 1 }
						}
						exit={
							canAnimate
								? {
										opacity: 0,
										transform: collapsedTransform,
										transition: {
											transform: {
												duration: MORPH_DURATION,
												ease: MORPH_EASE_REVERSE,
											},
											opacity: {
												duration: FADE_DURATION,
												ease: FADE_EASE_REVERSE,
											},
										},
									}
								: { opacity: 0 }
						}
						transition={{
							transform: { duration: MORPH_DURATION, ease: MORPH_EASE },
							opacity: { duration: FADE_DURATION, ease: FADE_EASE },
						}}
						className="absolute top-0 left-0 z-50 origin-center outline-none"
					>
						<WidgetSurface
							name="weather"
							size="tall"
							appearance={weather.appearance ?? "flat"}
							data-time={atmosphere.time}
							data-condition={atmosphere.condition}
							className="relative transition-[background-color,background-image] duration-500 motion-reduce:transition-none"
						>
							<motion.div
								key={`${atmosphere.time}-${atmosphere.condition}`}
								aria-hidden="true"
								initial={canAnimate ? { opacity: 0 } : false}
								animate={{ opacity: 1 }}
								transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
								className="pointer-events-none absolute inset-0"
								style={{ background: CONDITION_WASH[atmosphere.condition] }}
							/>
							{forecastCard(true)}
						</WidgetSurface>
					</motion.div>
				) : null}
			</AnimatePresence>
		</div>
	);
}
