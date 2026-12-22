import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { preflightBackup } from "../src/lib/backup-format";
import { createManifest } from "../manifest";

// Spots rebrand: the visible brand is Spots everywhere user-facing, while
// internal identifiers (storage/IndexedDB keys, backup format, gecko id,
// workspace package names) stay put so pre-rebrand saves still load.

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8");

const GECKO_ID = "{a1e9c3d2-5b74-4f08-9d26-3c8f70b41e55}";

test("manifest name and command use the Spots brand in both flavors", () => {
	for (const browser of ["chrome", "firefox"] as const) {
		const manifest = createManifest({ browser });
		expect(manifest.name).toBe("Spots");
		expect(manifest.commands?.["add-current-page"]?.description).toBe(
			"Save current page to Spots",
		);
		// Internal id preserved: changing it would orphan existing installs.
		expect(manifest.browser_specific_settings?.gecko?.id).toBe(GECKO_ID);
	}
});

test("English locale app name matches the manifest name", () => {
	const messages = JSON.parse(read("../public/_locales/en/messages.json"));
	expect(messages.appName.message).toBe("Spots");
});

test("entrypoint titles carry the Spots brand", () => {
	expect(read("../entrypoints/newtab/index.html")).toContain(
		"<title>Spots</title>",
	);
	expect(read("../entrypoints/popup/index.html")).toContain(
		"<title>Spots</title>",
	);
	expect(read("../entrypoints/capture.html")).toContain("Spots</title>");
	for (const page of [
		"../entrypoints/newtab/index.html",
		"../entrypoints/popup/index.html",
		"../entrypoints/capture.html",
	]) {
		expect(read(page)).not.toContain("kTab");
	}
});

test("icon sources are versioned and the PNG set matches its names", () => {
	for (const svg of [
		"spots-icon-dark.svg",
		"spots-mark.svg",
		"spots-mark-dark.svg",
		"spots-mark-light.svg",
	]) {
		expect(read(`../public/icon/${svg}`)).toContain('aria-label="Spots"');
	}
	const pngSize = (name: string) => {
		const bytes = readFileSync(
			new URL(`../public/icon/${name}`, import.meta.url),
		);
		// PNG signature (8) + IHDR length/type (8) then width/height.
		return {
			width: bytes.readUInt32BE(16),
			height: bytes.readUInt32BE(20),
		};
	};
	for (const size of [16, 32, 48, 96, 128]) {
		expect(pngSize(`${size}.png`)).toEqual({ width: size, height: size });
	}
	for (const size of [16, 32, 48, 128]) {
		expect(pngSize(`icon${size}.png`)).toEqual({
			width: size,
			height: size,
		});
	}
});

test("internal storage and database ids are unchanged", () => {
	// IndexedDB name and storage keys keep their pre-rebrand values so
	// existing installs open the same database and read the same saves.
	expect(read("../src/lib/idb.ts")).toContain('DB_NAME = "perch-db"');
	expect(read("../src/lib/storage.ts")).toContain(
		'RESET_GENERATION_KEY = "perch-reset-generation"',
	);
	expect(read("../src/stores/icon-cache-store.ts")).toContain(
		'ICON_CACHE_STORAGE_KEY = "ktab-icon-cache"',
	);
});

test("pre-rebrand backups still preflight; only the error brand changed", () => {
	expect(() => preflightBackup("{nope")).toThrow(
		"That file is not a valid Spots backup.",
	);
	const backup = JSON.stringify({
		folders: [{ id: "f1", name: "Folder", createdAt: 0, updatedAt: 0 }],
		cards: [],
		activeFolderId: "f1",
		settings: {},
	});
	expect(preflightBackup(backup)).toEqual({ folders: 1, cards: 0 });
});
