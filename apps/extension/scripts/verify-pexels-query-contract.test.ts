import { expect, test } from "bun:test";

import { normalizePexelsQuery as normalizeProxyQuery } from "../../web/src/lib/pexels-proxy";
import { DEFAULT_SETUP } from "../src/lib/constants";
import {
	normalizePexelsQuery,
	PEXELS_MAX_QUERY_LENGTH,
} from "../src/lib/pexels";
import { normalizeState } from "../src/lib/storage";
import {
	PEXELS_CURATED_QUERIES,
	PEXELS_RANDOM_QUERY,
} from "../src/lib/wallpaper-random";

test("extension queries meet the proxy's 80-character boundary after Unicode normalization", () => {
	expect(PEXELS_MAX_QUERY_LENGTH).toBe(80);
	for (const value of [
		"a".repeat(80),
		"a".repeat(81),
		"a".repeat(100),
		"Ｊ".repeat(81),
		"İ".repeat(80),
	]) {
		const query = normalizePexelsQuery(value);
		expect(query.length).toBeLessThanOrEqual(PEXELS_MAX_QUERY_LENGTH);
		expect(normalizeProxyQuery(query)).toBe(query);
	}
	expect(normalizePexelsQuery("a".repeat(80))).toHaveLength(80);
});

test("persisted query migration retains valid preferences and bounds legacy long input", () => {
	for (const value of ["Spider-Man Japan", "J".repeat(80), "J".repeat(100)]) {
		const setup = structuredClone(DEFAULT_SETUP);
		setup.settings.background.pexelsQuery = value;
		const query = normalizeState(setup).settings.background.pexelsQuery;
		expect(query).toBe(value.slice(0, PEXELS_MAX_QUERY_LENGTH));
		expect(() =>
			normalizeProxyQuery(normalizePexelsQuery(query)),
		).not.toThrow();
	}
});

test("legacy theme queries rejoin the curated Random pool", () => {
	for (const legacy of [
		"cinematic nature landscape 4k",
		"mountain landscape cinematic 4k",
		"beach ocean landscape 4k",
		"planet earth from space 4k",
		"cinematic city 4k",
		"minimalist landscape 4k",
		"curated wallpaper",
	]) {
		const setup = structuredClone(DEFAULT_SETUP);
		setup.settings.background.pexelsQuery = legacy;
		expect(normalizeState(setup).settings.background.pexelsQuery).toBe(
			PEXELS_RANDOM_QUERY,
		);
	}
});

test("the Random pool is the curated 8k list with no 4k leftovers", () => {
	expect(PEXELS_CURATED_QUERIES).toHaveLength(7);
	expect(new Set(PEXELS_CURATED_QUERIES).size).toBe(
		PEXELS_CURATED_QUERIES.length,
	);
	for (const query of PEXELS_CURATED_QUERIES) {
		expect(query).toMatch(/(?:^|\s)8k(?:\s|$)/i);
		expect(query).not.toMatch(/4k/i);
		expect(query.length).toBeLessThanOrEqual(80);
	}
	// Custom user queries survive; only the retired theme list is gone.
	const setup = structuredClone(DEFAULT_SETUP);
	setup.settings.background.pexelsQuery = "Spider-Man Japan";
	expect(normalizeState(setup).settings.background.pexelsQuery).toBe(
		"Spider-Man Japan",
	);
});
