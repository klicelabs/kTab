import { NextResponse } from "next/server";

/**
 * macOS app icons for the hero, proxied server-side.
 *
 * The macosicons API key is a server secret: it is read from the environment
 * here and never leaves the server. The browser only ever sees image URLs.
 *
 * Free-tier budgets are small (50 requests a month), so this route fetches a
 * fixed curated set and caches it for a week — roughly 26 requests a month.
 * Without a key it answers `configured: false` and the hero falls back to the
 * site icons kTab itself resolves for its cards.
 */

export const revalidate = 604800;

const API_URL = "https://api.macosicons.com/api/v1/search";
const REVALIDATE_SECONDS = 604800;

/** One icon per hero slot. Keep this list in sync with `hero-icons.ts`. */
const CURATED_APPS = [
	"Safari",
	"Figma",
	"Spotify",
	"Notion",
	"Slack",
	"Linear",
] as const;

interface MacOsIconHit {
	appName?: string;
	lowResPngUrl?: string;
}

interface MacOsIconSearchResponse {
	hits?: MacOsIconHit[];
}

export interface HeroIconPayload {
	name: string;
	src: string;
}

async function searchIcon(
	name: string,
	apiKey: string,
): Promise<HeroIconPayload | null> {
	try {
		const response = await fetch(API_URL, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-api-key": apiKey,
			},
			body: JSON.stringify({ query: name, limit: 1 }),
			next: { revalidate: REVALIDATE_SECONDS },
		});

		if (!response.ok) return null;

		const data = (await response.json()) as MacOsIconSearchResponse;
		const hit = data.hits?.[0];
		if (!hit?.lowResPngUrl) return null;

		return { name, src: hit.lowResPngUrl };
	} catch {
		return null;
	}
}

export async function GET() {
	const apiKey = process.env.MACOSICONS_API_KEY;
	if (!apiKey) {
		return NextResponse.json({ configured: false, icons: [] });
	}

	const results = await Promise.all(
		CURATED_APPS.map((name) => searchIcon(name, apiKey)),
	);
	const icons = results.filter(
		(icon): icon is HeroIconPayload => icon !== null,
	);

	return NextResponse.json(
		{ configured: true, icons },
		{
			headers: {
				"cache-control": `public, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=86400`,
			},
		},
	);
}
