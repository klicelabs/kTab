import { expect, test } from "bun:test";

// In-memory localStorage shim. wallpaper-snapshot.ts touches localStorage
// lazily (inside functions, typeof-guarded), so setting this before the
// dynamic import exercises the real read/write paths.
const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
	getItem: (k: string) => (mem.has(k) ? (mem.get(k) as string) : null),
	setItem: (k: string, v: string) => void mem.set(k, String(v)),
	removeItem: (k: string) => void mem.delete(k),
	clear: () => mem.clear(),
};

const {
	WALLPAPER_SNAPSHOT_KEY,
	WALLPAPER_SNAPSHOT_NEUTRAL,
	writeWallpaperSnapshot,
	readWallpaperSnapshot,
	snapshotToCss,
	snapshotToBackgroundPatch,
} = await import("../src/lib/wallpaper-snapshot");

function bg(overrides: Record<string, unknown>) {
	return {
		type: "wallpaper",
		color: "#0A0A0C",
		gradientId: null,
		imageId: null,
		wallpaperId: "tokyo-skyline",
		customWallpaper: null,
		...overrides,
	};
}

test("bundled wallpaper round-trips with its discriminator", () => {
	mem.clear();
	writeWallpaperSnapshot(
		bg({ type: "wallpaper", wallpaperId: "bonsai-rock-milky-way" }),
	);
	expect(JSON.parse(mem.get(WALLPAPER_SNAPSHOT_KEY) as string)).toEqual({
		type: "bundled",
		id: "bonsai-rock-milky-way",
	});
	const snap = readWallpaperSnapshot();
	expect(snap).toEqual({ type: "bundled", id: "bonsai-rock-milky-way" });
	if (!snap) throw new Error("bundled snapshot missing");
	expect(snapshotToCss(snap)).toContain("bonsai-rock-milky-way.avif");
	expect(snapshotToBackgroundPatch(snap)).toEqual({
		type: "wallpaper",
		wallpaperId: "bonsai-rock-milky-way",
		imageId: null,
		gradientId: null,
	});
});

test("solid colour round-trips; non-hex colours never reach the mirror", () => {
	mem.clear();
	writeWallpaperSnapshot(bg({ type: "solid", color: "#ff0000" }));
	expect(readWallpaperSnapshot()).toEqual({ type: "solid", color: "#ff0000" });
	expect(snapshotToCss({ type: "solid", color: "#ff0000" })).toBe("#ff0000");

	// Stored data is untrusted: an injection string must clear the mirror,
	// never land in a <style> payload.
	writeWallpaperSnapshot(
		bg({ type: "solid", color: 'red";</style><script>alert(1)</script>' }),
	);
	expect(mem.has(WALLPAPER_SNAPSHOT_KEY)).toBe(false);
	expect(readWallpaperSnapshot()).toBeNull();
});

test("custom image maps to the neutral surface, never the default image", () => {
	mem.clear();
	writeWallpaperSnapshot(bg({ type: "image", imageId: "bg-123" }));
	expect(readWallpaperSnapshot()).toEqual({ type: "custom", id: "bg-123" });
	const css = snapshotToCss({ type: "custom", id: "bg-123" });
	expect(css).toBe(WALLPAPER_SNAPSHOT_NEUTRAL);
	expect(css).not.toContain("url(");
	expect(snapshotToBackgroundPatch({ type: "custom", id: "bg-123" })).toEqual({
		type: "image",
		imageId: "bg-123",
		wallpaperId: null,
		gradientId: null,
	});
});

test("none round-trips to the clean light surface recipe", () => {
	mem.clear();
	writeWallpaperSnapshot(bg({ type: "none" }));
	expect(readWallpaperSnapshot()).toEqual({ type: "none" });
	const css = snapshotToCss({ type: "none" });
	expect(css).toBe("linear-gradient(180deg,#f6f7fa,#e9edf3)");
});

test("gradient mirrors its id and paints without a network request", () => {
	mem.clear();
	writeWallpaperSnapshot(bg({ type: "gradient", gradientId: "sunset" }));
	expect(readWallpaperSnapshot()).toEqual({ type: "gradient", id: "sunset" });
	const css = snapshotToCss({ type: "gradient", id: "sunset" });
	expect(css).toContain("linear-gradient");
	expect(snapshotToBackgroundPatch({ type: "gradient", id: "sunset" })).toEqual(
		{
			type: "gradient",
			gradientId: "sunset",
			wallpaperId: null,
			imageId: null,
		},
	);
	// Unknown ids never reach a <style> payload.
	expect(snapshotToCss({ type: "gradient", id: "deleted" })).toBeNull();
});

test("pexels mirrors its identity and paints neutral, never the default wallpaper", () => {
	mem.clear();
	writeWallpaperSnapshot(
		bg({
			type: "pexels",
			pexelsImageId: "pexels_1",
			pexelsPosition: "top",
			pexelsQuery: "forest",
			pexelsFrequency: "hourly",
			pexelsLastFetched: 1234,
		}),
	);
	const snap = readWallpaperSnapshot();
	expect(snap).toEqual({
		type: "pexels",
		id: "pexels_1",
		position: "top",
		query: "forest",
		frequency: "hourly",
		lastFetched: 1234,
	});
	if (!snap) throw new Error("pexels snapshot missing");
	const css = snapshotToCss(snap);
	expect(css).toBe(WALLPAPER_SNAPSHOT_NEUTRAL);
	expect(css).not.toContain("url(");
	expect(snapshotToBackgroundPatch(snap)).toMatchObject({
		type: "pexels",
		pexelsImageId: "pexels_1",
		pexelsPosition: "top",
		pexelsQuery: "forest",
		pexelsFrequency: "hourly",
		pexelsLastFetched: 1234,
		wallpaperId: null,
		imageId: null,
		gradientId: null,
	});

	// No photo downloaded yet: still mirrors, so frame 1 is a neutral surface
	// rather than the bundled default.
	writeWallpaperSnapshot(bg({ type: "pexels", pexelsImageId: null }));
	expect(readWallpaperSnapshot()).toMatchObject({ type: "pexels", id: null });
});

test("unknown ids keep no mirror; malformed mirror reads null", () => {
	mem.clear();
	writeWallpaperSnapshot(
		bg({ type: "wallpaper", wallpaperId: "deleted-pack" }),
	);
	expect(mem.has(WALLPAPER_SNAPSHOT_KEY)).toBe(false);

	mem.set(WALLPAPER_SNAPSHOT_KEY, "{not json");
	expect(readWallpaperSnapshot()).toBeNull();
	mem.set(WALLPAPER_SNAPSHOT_KEY, JSON.stringify({ type: "bundled" }));
	expect(readWallpaperSnapshot()).toBeNull();
	mem.set(
		WALLPAPER_SNAPSHOT_KEY,
		JSON.stringify({ type: "pexels", id: "p1", position: "diagonal" }),
	);
	expect(readWallpaperSnapshot()).toBeNull();
	mem.delete(WALLPAPER_SNAPSHOT_KEY);
	expect(readWallpaperSnapshot()).toBeNull();
});
