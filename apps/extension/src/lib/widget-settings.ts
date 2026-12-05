import type { Settings } from "../types";

/**
 * One settings patch turns every widget off together — the shelf's ⋯ menu is
 * its only entry point, so the write stays a single coalesced settings save.
 */
export function disableAllWidgets(
	widgets: Pick<Settings, "weather" | "widgets">,
): Partial<Settings> {
	return {
		weather: { ...widgets.weather, enabled: false },
		widgets: {
			...widgets.widgets,
			music: { ...widgets.widgets.music, enabled: false },
			market: { ...widgets.widgets.market, enabled: false },
			github: { ...widgets.widgets.github, enabled: false },
		},
	};
}
