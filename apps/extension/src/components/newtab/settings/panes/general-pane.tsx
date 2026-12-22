import { Switch } from "@ktab/ui/components/switch";
import type { IconName } from "@ktab/ui/icons/icon";
import { HOVER_EFFECTS, type HoverEffect } from "../../../../lib/hover-effect";
import { useTwoSectionCompactViewport } from "../../../../hooks/use-two-section-compact-viewport";
import { useSetupStore } from "../../../../stores/setup-store";
import type {
	CardAspect,
	FolderOpenBehavior,
	LinkOpenMode,
	TitleSource,
} from "../../../../types";
import { QuickLinksSettings } from "../../quick-links-settings";
import { SectionCard } from "../shared/section-card";
import { SegmentedControl } from "../shared/segmented-control";
import { SelectRow } from "../shared/select-row";
import { SettingRow } from "../shared/setting-row";
import { SettingsGroup } from "../shared/settings-group";
import { useSettingsCompact } from "../shared/settings-shell-context";
import { SETTINGS_PAGE, SETTINGS_SWITCH } from "../shared/settings-tokens";
import { TabSwitcherShortcut } from "../tab-switcher-shortcut";

const TILE_SIZE_OPTIONS = [
	{ value: "small", label: "Small" },
	{ value: "medium", label: "Medium" },
	{ value: "large", label: "Large" },
] as const;

/** Hover answers for cards, icons and quick links — one choice for all. */
const HOVER_EFFECT_OPTIONS = HOVER_EFFECTS.map((effect) => ({
	value: effect.value,
	label: effect.label,
}));

const COLUMN_OPTIONS = [4, 5, 6, 7, 8, 9, 10].map((n) => ({
	value: String(n),
	label: `${n} columns`,
}));

const LAYOUT_OPTIONS = [
	{ value: "card", label: "Cards" },
	{ value: "icon", label: "Icons" },
] as const;

const TITLE_SOURCE_OPTIONS = [
	{ value: "saved", label: "Saved title" },
	{ value: "site", label: "Site name from URL" },
] as const;

const LINK_OPEN_OPTIONS: readonly {
	value: LinkOpenMode;
	label: string;
}[] = [
	{ value: "app", label: "In app when available" },
	{ value: "browser", label: "Always in browser" },
];

const FOLDER_OPEN_OPTIONS: readonly {
	value: FolderOpenBehavior;
	label: string;
	description: string;
}[] = [
	{
		value: "navigate",
		label: "Enter folder",
		description:
			"Opens the folder as its own page, replacing the current view. This is the current behavior.",
	},
	{
		value: "expand",
		label: "Expand in place",
		description:
			"Opens a floating panel over the current page, like folders on macOS. Press Esc or click outside to close it.",
	},
];

const CARD_SHAPES: readonly {
	value: CardAspect;
	icon: IconName;
	label: string;
}[] = [
	{ value: "vertical", icon: "rectangle-vertical", label: "Portrait" },
	{ value: "horizontal", icon: "rectangle-horizontal", label: "Landscape" },
	{ value: "square", icon: "square", label: "Square" },
];

/**
 * General owns the dashboard grid itself — tiles, columns, titles, link
 * behavior, quick links, and the keyboard shortcut. Widget configuration has
 * its own Widgets pane, so no setting is split across two pages.
 */
export function GeneralPane() {
	// Compact shell: grid density is derived from tile size, hover has no
	// pointer to answer, and there is no physical keyboard to shortcut —
	// those controls only render on spacious shells (values preserved).
	const compact = useSettingsCompact();
	const tileSize = useSetupStore((s) => s.settings.tileSize);
	const maxColumns = useSetupStore((s) => s.settings.maxColumns);
	const gridFit = useSetupStore((s) => s.settings.gridFit);
	const hoverEffect = useSetupStore((s) => s.settings.hoverEffect);
	const dialLayout = useSetupStore((s) => s.settings.dialLayout);
	const cardAspect = useSetupStore((s) => s.settings.cardAspect);
	const iconShowLabel = useSetupStore((s) => s.settings.iconShowLabel);
	const iconTileSurface = useSetupStore((s) => s.settings.iconTileSurface);
	const defaultTitleSource = useSetupStore(
		(s) => s.settings.defaultTitleSource,
	);
	const showTitle = useSetupStore((s) => s.settings.showTitle);
	const twoSectionLayout = useSetupStore((s) => s.settings.twoSectionLayout);
	// Phone/tablet viewports always run two-section (derived in App);
	// the mode selector does not render there — the saved value only
	// governs desktop widths.
	const twoSectionCompactViewport = useTwoSectionCompactViewport();
	const openInNewTab = useSetupStore((s) => s.settings.openInNewTab);
	const linkOpenMode = useSetupStore((s) => s.settings.linkOpenMode);
	const folderOpenBehavior = useSetupStore(
		(s) => s.settings.folderOpenBehavior,
	);
	const updateSettings = useSetupStore((s) => s.updateSettings);

	return (
		<div className={SETTINGS_PAGE}>
			<SettingsGroup title="Dashboard">
				{/* Appearance, density and click behavior form one group. Every row
			    names its own setting; the fieldsets keep their aria-labels so the
			    grouping still reaches assistive tech. */}
				<SectionCard>
					<fieldset
						className="m-0 border-0 p-0"
						aria-label="Bookmark appearance"
					>
						<SelectRow
							label="Display style"
							icon="layout"
							value={dialLayout}
							options={LAYOUT_OPTIONS}
							onChange={(v) =>
								updateSettings({ dialLayout: v as "card" | "icon" })
							}
						/>

						<SelectRow
							label="Tile size"
							icon="grid"
							value={tileSize}
							options={TILE_SIZE_OPTIONS}
							onChange={(v) =>
								updateSettings({ tileSize: v as "small" | "medium" | "large" })
							}
						/>

						{dialLayout === "card" ? (
							<SettingRow label="Card shape" icon="rectangle-horizontal">
								<SegmentedControl
									label="Card shape"
									iconOnly
									value={cardAspect}
									options={CARD_SHAPES}
									onChange={(value) => updateSettings({ cardAspect: value })}
									className="w-[7.5rem]"
								/>
							</SettingRow>
						) : (
							<>
								<SettingRow label="Show labels" icon="text">
									<Switch
										className={SETTINGS_SWITCH}
										aria-label="Show labels"
										checked={iconShowLabel}
										onCheckedChange={(checked: boolean) =>
											updateSettings({ iconShowLabel: checked })
										}
									/>
								</SettingRow>
								<SettingRow
									label="Icon surfaces"
									icon="stack"
									tooltip="Place each icon and label on a shared surface. Its material follows the glass appearance setting."
								>
									<Switch
										className={SETTINGS_SWITCH}
										aria-label="Icon surfaces"
										checked={iconTileSurface}
										onCheckedChange={(checked: boolean) =>
											updateSettings({ iconTileSurface: checked })
										}
									/>
								</SettingRow>
							</>
						)}

						{dialLayout === "card" ? (
							<SettingRow label="Show site titles" icon="text">
								<Switch
									className={SETTINGS_SWITCH}
									aria-label="Show site titles"
									checked={showTitle}
									onCheckedChange={(checked: boolean) =>
										updateSettings({ showTitle: checked })
									}
								/>
							</SettingRow>
						) : null}
						<SelectRow
							label="Default title source"
							icon="text"
							tooltip="Applies to bookmarks without their own title source."
							value={defaultTitleSource}
							options={TITLE_SOURCE_OPTIONS}
							onChange={(value) =>
								updateSettings({ defaultTitleSource: value as TitleSource })
							}
						/>
					</fieldset>

					{compact ? null : (
						<>
							<fieldset
								className="m-0 border-0 p-0"
								aria-label="Bookmark grid density"
							>
								<SettingRow
									label="Fit content"
									icon="columns"
									tooltip="Tiles fill the grid's full width; the first row stays centered and the rest align left."
								>
									<Switch
										className={SETTINGS_SWITCH}
										aria-label="Fit content"
										checked={gridFit}
										onCheckedChange={(checked: boolean) =>
											updateSettings({ gridFit: checked })
										}
									/>
								</SettingRow>
								{gridFit ? null : (
									<SelectRow
										label="Columns"
										icon="columns"
										value={String(maxColumns)}
										options={COLUMN_OPTIONS}
										onChange={(v) =>
											updateSettings({ maxColumns: Number.parseInt(v, 10) })
										}
									/>
								)}
							</fieldset>

							<fieldset
								className="m-0 border-0 p-0"
								aria-label="Tile hover effect"
							>
								<SelectRow
									label="Hover effect"
									icon="sparkles"
									tooltip="How cards, icons and quick links answer the pointer."
									value={hoverEffect}
									options={HOVER_EFFECT_OPTIONS}
									onChange={(value) => updateSettings({ hoverEffect: value })}
								/>
							</fieldset>
						</>
					)}

					{!twoSectionCompactViewport && (
						<fieldset className="m-0 border-0 p-0" aria-label="Home layout">
							<SettingRow
								label="Two-section home"
								icon="layout"
								tooltip="Clock, search and widgets get a full-screen first section; folder navigation and bookmarks start in the section below."
							>
								<Switch
									className={SETTINGS_SWITCH}
									aria-label="Two-section home"
									checked={twoSectionLayout}
									onCheckedChange={(checked: boolean) =>
										updateSettings({ twoSectionLayout: checked })
									}
								/>
							</SettingRow>
						</fieldset>
					)}

					<fieldset
						className="m-0 border-0 p-0"
						aria-label="Bookmark click behavior"
					>
						<SettingRow
							label="Open in new tab"
							icon="external-link"
							tooltip="Keep this page open when you click a tile."
						>
							<Switch
								className={SETTINGS_SWITCH}
								aria-label="Open in new tab"
								checked={openInNewTab}
								onCheckedChange={(checked: boolean) =>
									updateSettings({ openInNewTab: checked })
								}
							/>
						</SettingRow>
						<SelectRow
							label="Mobile link opening"
							icon="globe"
							tooltip="On Android, choose whether links to services with an installed app (like YouTube) open in the app or stay in this browser. Desktop is unchanged, and browsers without a known package keep the current behavior."
							value={linkOpenMode}
							options={LINK_OPEN_OPTIONS}
							onChange={(value) =>
								updateSettings({ linkOpenMode: value })
							}
						/>
						<SettingRow label="Folder click" icon="folder-open">
							<SegmentedControl
								label="Folder click"
								value={folderOpenBehavior}
								options={FOLDER_OPEN_OPTIONS}
								onChange={(value) =>
									updateSettings({ folderOpenBehavior: value })
								}
								className="w-[13.5rem]"
							/>
						</SettingRow>
						<p className="px-4 pb-2.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
							{
								FOLDER_OPEN_OPTIONS.find(
									(option) => option.value === folderOpenBehavior,
								)?.description
							}
						</p>
					</fieldset>
				</SectionCard>
			</SettingsGroup>

			<QuickLinksSettings />

			{compact ? null : (
				<SettingsGroup title="Keyboard">
					<TabSwitcherShortcut />
				</SettingsGroup>
			)}
		</div>
	);
}
