import type { ReactNode } from "react";
import { cn } from "../../../../lib/utils";
import { pexelsCreditUrl } from "../../../../lib/wallpaper-presentation";
import {
	refreshWallpaper,
	useWallpaperStatus,
} from "../../../../services/wallpaper";
import { useSetupStore } from "../../../../stores/setup-store";
import type { WallpaperFrequency } from "../../../../types";
import { SectionCard } from "../shared/section-card";
import { SelectRow } from "../shared/select-row";
import { SettingRow } from "../shared/setting-row";
import { SettingsAction } from "../shared/settings-action";
import { SETTINGS_FOCUS_RING } from "../shared/settings-tokens";

const FREQUENCIES: readonly { value: WallpaperFrequency; label: string }[] = [
	{ value: "per-tab", label: "Every new tab" },
	{ value: "hourly", label: "Hourly" },
	{ value: "daily", label: "Daily" },
	{ value: "daylight", label: "Follow daylight" },
	{ value: "locked", label: "Manual" },
];

/**
 * The Random controls: rotation frequency, the current photo's credit and the
 * manual next-photo action. They live at the top of the Wallpaper pane and
 * render only while Random is the active background source.
 */
export function RandomControls(): ReactNode {
	const background = useSetupStore((state) => state.settings.background);
	const updateBackground = useSetupStore((state) => state.updateBackground);
	const status = useWallpaperStatus((state) => state.status);
	const message = useWallpaperStatus((state) => state.message);
	const loading = status === "loading";
	const currentPhoto = background.pexelsPhoto;

	return (
		<SectionCard>
			<SelectRow
				label="Change photo"
				icon="timer"
				value={background.pexelsFrequency}
				options={FREQUENCIES}
				onChange={(value) => {
					updateBackground({ pexelsFrequency: value });
				}}
			/>
			<SettingRow
				label={
					<span className="flex min-w-0 flex-col gap-0.5 text-left">
						<span>{currentPhoto ? "Current photo" : "Choose a photo"}</span>
						<a
							href={
								pexelsCreditUrl(currentPhoto?.url) ?? "https://www.pexels.com/"
							}
							target="_blank"
							rel="noopener noreferrer"
							className={cn(
								"max-w-full truncate font-normal text-neutral-600 text-xs leading-relaxed underline decoration-current/40 underline-offset-4 hover:decoration-current dark:text-neutral-300",
								SETTINGS_FOCUS_RING,
							)}
						>
							{currentPhoto
								? `Photo by ${currentPhoto.photographer}`
								: "Explore photos"}
						</a>
					</span>
				}
				icon="image"
			>
				<SettingsAction
					icon={loading ? "loader" : "refresh"}
					className={
						loading ? "[&_[data-icon=inline-start]]:animate-spin" : undefined
					}
					onClick={() => {
						refreshWallpaper(true).catch(() => undefined);
					}}
					disabled={loading}
				>
					{loading ? "Loading photo…" : "Next photo"}
				</SettingsAction>
			</SettingRow>
			<p
				role="status"
				aria-live="polite"
				aria-atomic="true"
				className={cn("text-xs leading-relaxed", message && "pt-3")}
			>
				{message ?? ""}
			</p>
		</SectionCard>
	);
}
