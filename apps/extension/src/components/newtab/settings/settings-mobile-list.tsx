import { Icon } from "@ktab/ui/icons/icon";
import { KtabShape } from "@ktab/ui/lib/shapes";
import { cn } from "../../../lib/utils";
import { SETTINGS_CATEGORY_CHROME } from "./settings-categories";
import {
	SETTINGS_PANE_LABELS,
	type SettingsPaneGroup,
	type SettingsPaneId,
} from "./settings-types";
import { SETTINGS_FOCUS_RING } from "./shared/settings-tokens";

/**
 * The compact Settings list: one card per group, one row per pane, chevron at
 * the right — the shape of the iOS Settings root.
 *
 * The rows are the only thing this module owns. Search, routing and the
 * subpage belong to the shell, so a filtered list is simply the groups it is
 * handed (an empty group is never passed in: `filterSettingsPaneGroups` drops
 * it, and an empty list renders the shell's empty state instead).
 */

/** Human group headings for the cards. The ids are the data model's, not copy. */
const GROUP_TITLES: Record<SettingsPaneGroup["id"], string> = {
	home: "Home",
	content: "Content",
	system: "System",
};

export interface SettingsMobileListProps {
	groups: readonly SettingsPaneGroup[];
	onSelectPane: (pane: SettingsPaneId) => void;
}

export function SettingsMobileList({
	groups,
	onSelectPane,
}: SettingsMobileListProps) {
	return (
		<div className="flex flex-col gap-5" data-settings-mobile-list="true">
			{groups.map((group) => (
				<section key={group.id} className="flex flex-col gap-2">
					<h3 className="px-4 font-medium text-[11px] text-neutral-500 uppercase tracking-[0.06em] dark:text-neutral-400">
						{GROUP_TITLES[group.id]}
					</h3>
					<ul
						className={cn(
							"m-0 list-none overflow-hidden p-0",
							KtabShape.section,
							"bg-neutral-900/[0.035] dark:bg-white/[0.05]",
						)}
					>
						{group.panes.map((pane, index) => {
							const chrome = SETTINGS_CATEGORY_CHROME[pane];
							return (
								<li key={pane} className="relative">
									{index > 0 ? (
										<span
											aria-hidden="true"
											className="pointer-events-none absolute inset-x-3 top-0 h-px bg-black/[0.06] dark:bg-white/[0.08]"
										/>
									) : null}
									<button
										type="button"
										data-settings-mobile-row={pane}
										onClick={() => onSelectPane(pane)}
										className={cn(
											"flex min-h-12 w-full items-center gap-3 px-3 text-left transition-colors duration-150 hover:bg-[var(--ktab-nav-selection)] hover:text-[var(--ktab-nav-selection-foreground)] active:bg-[var(--ktab-nav-selection)] active:text-[var(--ktab-nav-selection-foreground)]",
											SETTINGS_FOCUS_RING,
										)}
									>
										<span
											className={cn(
												"flex size-7 shrink-0 items-center justify-center text-white",
												KtabShape.pill,
												chrome.tile,
											)}
										>
											<Icon
												name={chrome.icon}
												size={15}
												strokeWidth={2.25}
												aria-hidden="true"
											/>
										</span>
										<span className="min-w-0 flex-1 truncate font-medium text-[14px] text-neutral-900 dark:text-neutral-100">
											{SETTINGS_PANE_LABELS[pane]}
										</span>
										<Icon
											name="chevron-right"
											size={15}
											className="shrink-0 text-neutral-400 dark:text-neutral-500"
											aria-hidden="true"
										/>
									</button>
								</li>
							);
						})}
					</ul>
				</section>
			))}
		</div>
	);
}
