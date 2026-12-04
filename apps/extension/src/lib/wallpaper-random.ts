/** Curated Random pool: the only queries the Random source ever draws from,
 * picked for very high resolution results (8k). Selection stays random across
 * the pooled results; the engine never repeats the same photo in sequence
 * (recent list in services/wallpaper.ts). */
export const PEXELS_CURATED_QUERIES = [
	"nature wallpaper 8k",
	"mountain wallpaper 8k",
	"ocean 8k wallpaper",
	"space 8k wallpaper",
	"city 8k wallpaper",
	"abstract wallpaper 8k",
	"8k mountain lake wallpaper",
] as const;

export const PEXELS_RANDOM_QUERY = "random";

/** Representative preview for the Random source card in the wallpaper library. */
export const PEXELS_LIBRARY_PREVIEW =
	"https://images.pexels.com/photos/3225517/pexels-photo-3225517.jpeg?auto=compress&cs=tinysrgb&w=320&h=240&fit=crop";
