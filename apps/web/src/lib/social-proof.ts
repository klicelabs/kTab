/**
 * Hero social proof, in one place.
 *
 * PLACEHOLDER VALUES. kTab has no store listing yet, so the rating below is
 * a stand-in for the badge layout only. Before any public deploy, replace
 * `rating` with the real Chrome Web Store figure: the hero must never ship
 * a number the store did not award. This mirrors the launch contract in
 * install.ts — one file to flip when the listing goes live.
 */

export const SOCIAL_PROOF = {
	/** Store rating shown next to the five stars. PLACEHOLDER until launch. */
	rating: "4.9",
	/** Where the rating lives, written to read naturally after "on". */
	store: "the Chrome Web Store",
} as const;
