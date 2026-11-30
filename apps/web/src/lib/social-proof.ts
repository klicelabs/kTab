/**
 * Hero social proof, in one place.
 *
 * kTab has no store listing yet, so the rating stays null until the store
 * awards one. The hero renders the number and store only when this value is
 * set; a placeholder must never ship as a rating.
 */
export const SOCIAL_PROOF: {
	/** Store rating shown next to the five stars. */
	rating: string | null;
	/** Where the rating lives, written to read naturally after "on". */
	store: string;
} = {
	rating: null,
	store: "the Chrome Web Store",
};
