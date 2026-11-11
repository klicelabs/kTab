"use client";

import { useEffect, useState } from "react";

export interface HeroIcon {
	readonly name: string;
	readonly src: string;
}

/**
 * Site icons used until (or instead of) the macOS icon service.
 *
 * These are the same DuckDuckGo `ip3` icons kTab itself paints as the
 * first-paint baseline for its cards — real artwork, never a stand-in drawn
 * for the landing page.
 */
export const FALLBACK_HERO_ICONS: readonly HeroIcon[] = [
	// The first two sit inline in the headline, so they lead with the most
	// legible marks over a photograph.
	{ name: "Figma", src: "https://icons.duckduckgo.com/ip3/figma.com.ico" },
	{ name: "Spotify", src: "https://icons.duckduckgo.com/ip3/spotify.com.ico" },
	{ name: "Linear", src: "https://icons.duckduckgo.com/ip3/linear.app.ico" },
	{ name: "GitHub", src: "https://icons.duckduckgo.com/ip3/github.com.ico" },
	{ name: "Notion", src: "https://icons.duckduckgo.com/ip3/notion.so.ico" },
	{ name: "Slack", src: "https://icons.duckduckgo.com/ip3/slack.com.ico" },
];

/**
 * Ask the server route for genuine macOS app icons. The API key never
 * reaches this code; without one the route reports `configured: false` and
 * the site icons above stay in place.
 */
export function useHeroIcons(): readonly HeroIcon[] {
	const [icons, setIcons] = useState<readonly HeroIcon[]>(FALLBACK_HERO_ICONS);

	useEffect(() => {
		const controller = new AbortController();

		fetch("/api/macosicons", { signal: controller.signal })
			.then((response) => (response.ok ? response.json() : null))
			.then((data: { configured?: boolean; icons?: HeroIcon[] } | null) => {
				if (!data?.configured) return;
				if (!Array.isArray(data.icons) || data.icons.length === 0) return;
				setIcons(data.icons);
			})
			.catch(() => {
				// Keep the fallback set; the hero never waits on the network.
			});

		return () => controller.abort();
	}, []);

	return icons;
}
