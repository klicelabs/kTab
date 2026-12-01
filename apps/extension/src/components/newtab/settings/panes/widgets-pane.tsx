import { Input } from "@ktab/ui/components/input";
import { Switch } from "@ktab/ui/components/switch";
import { cn } from "../../../../lib/utils";
import { useSetupStore } from "../../../../stores/setup-store";
import { SectionCard } from "../shared/section-card";
import { SelectRow } from "../shared/select-row";
import { SettingRow } from "../shared/setting-row";
import { SettingsExpandable } from "../shared/settings-expandable";
import { SettingsGroup } from "../shared/settings-group";
import {
	SETTINGS_CONTROL_WIDTH,
	SETTINGS_INPUT,
	SETTINGS_PAGE,
	SETTINGS_RADIUS,
	SETTINGS_SWITCH,
} from "../shared/settings-tokens";
import { SliderRow } from "../shared/slider-row";
import { WeatherSettings } from "./weather-settings";
import { WidgetSettings } from "./widget-settings";

const COMMON_TIMEZONES = [
	{ value: "auto", label: "Automatic" },
	{ value: "UTC", label: "UTC" },
	{ value: "America/New_York", label: "New York" },
	{ value: "America/Chicago", label: "Chicago" },
	{ value: "America/Denver", label: "Denver" },
	{ value: "America/Los_Angeles", label: "Los Angeles" },
	{ value: "America/Sao_Paulo", label: "São Paulo" },
	{ value: "Europe/London", label: "London" },
	{ value: "Europe/Paris", label: "Paris / Berlin" },
	{ value: "Asia/Tokyo", label: "Tokyo" },
	{ value: "Asia/Shanghai", label: "Shanghai" },
	{ value: "Australia/Sydney", label: "Sydney" },
];

/**
 * Widgets owns every dashboard widget in one place: clock, date, greeting,
 * weather, and the media/market/GitHub cards. General stays about the
 * dashboard grid itself, so a widget setting is never split across panes.
 */
export function WidgetsPane() {
	const clock = useSetupStore((s) => s.settings.clock);
	const greeting = useSetupStore((s) => s.settings.greeting);
	const updateClock = useSetupStore((s) => s.updateClock);
	const updateGreeting = useSetupStore((s) => s.updateGreeting);

	return (
		<div className={SETTINGS_PAGE}>
			{/* Clock — one widget, one block: only its own settings live here. */}
			<SectionCard>
				<SettingRow label="Clock" icon="clock">
					<Switch
						className={SETTINGS_SWITCH}
						aria-label="Show clock"
						checked={clock.enabled}
						onCheckedChange={(checked: boolean) =>
							updateClock({ enabled: checked })
						}
					/>
				</SettingRow>

				<SettingsExpandable expanded={clock.enabled} label="Clock options">
					<SelectRow
						label="Time zone"
						icon="globe"
						tooltip="Automatic follows your system time zone."
						value={clock.timezone || "auto"}
						options={COMMON_TIMEZONES}
						onChange={(v) => updateClock({ timezone: v })}
					/>

					{clock.enabled ? (
						<SettingRow label="24-hour time" icon="timer">
							<Switch
								className={SETTINGS_SWITCH}
								aria-label="Use 24-hour time"
								checked={clock.format24}
								onCheckedChange={(checked: boolean) =>
									updateClock({ format24: checked })
								}
							/>
						</SettingRow>
					) : null}

					{clock.enabled ? (
						<SettingRow label="Show seconds" icon="hourglass">
							<Switch
								className={SETTINGS_SWITCH}
								aria-label="Show seconds"
								checked={clock.showSeconds}
								onCheckedChange={(checked: boolean) =>
									updateClock({ showSeconds: checked })
								}
							/>
						</SettingRow>
					) : null}

					{clock.enabled ? (
						<SliderRow
							label="Clock size"
							icon="text"
							value={clock.size}
							suffix="%"
							min={60}
							max={200}
							step={10}
							onChange={(v) => updateClock({ size: v })}
						/>
					) : null}
				</SettingsExpandable>
			</SectionCard>

			{/* Date — toggled and sized independently of the clock. */}
			<SectionCard>
				<SettingRow
					label="Date"
					icon="clock"
					tooltip="Show the date independently from the clock."
				>
					<Switch
						className={SETTINGS_SWITCH}
						aria-label="Show date"
						checked={clock.dateEnabled}
						onCheckedChange={(checked: boolean) =>
							updateClock({ dateEnabled: checked })
						}
					/>
				</SettingRow>

				<SettingsExpandable expanded={clock.dateEnabled} label="Date options">
					<SliderRow
						label="Date size"
						icon="clock"
						value={clock.dateSize}
						suffix="%"
						min={60}
						max={200}
						step={10}
						onChange={(v) => updateClock({ dateSize: v })}
					/>
				</SettingsExpandable>
			</SectionCard>

			{/* Greeting — the other text widget. */}
			<SectionCard>
				<SettingRow
					label="Greeting"
					icon="user"
					tooltip="A short hello above your tiles. Independent from the clock."
				>
					<Switch
						className={SETTINGS_SWITCH}
						aria-label="Show greeting"
						checked={greeting.enabled}
						onCheckedChange={(checked: boolean) =>
							updateGreeting({ enabled: checked })
						}
					/>
				</SettingRow>

				<SettingsExpandable
					expanded={greeting.enabled}
					label="Greeting options"
				>
					<SettingRow label="Your name" icon="pencil">
						<Input
							id="greeting-name-input"
							aria-label="Your name"
							placeholder="e.g. Alex"
							value={greeting.name}
							onChange={(e) => updateGreeting({ name: e.target.value })}
							className={cn(
								SETTINGS_CONTROL_WIDTH,
								SETTINGS_RADIUS.control,
								"h-9 px-3 text-sm",
								SETTINGS_INPUT,
							)}
						/>
					</SettingRow>

					<SliderRow
						label="Greeting size"
						icon="text"
						value={greeting.size}
						suffix="%"
						min={60}
						max={200}
						step={10}
						onChange={(v) => updateGreeting({ size: v })}
					/>
				</SettingsExpandable>
			</SectionCard>

			<SettingsGroup title="Weather">
				<WeatherSettings />
			</SettingsGroup>

			<SettingsGroup title="More widgets">
				<WidgetSettings />
			</SettingsGroup>
		</div>
	);
}
