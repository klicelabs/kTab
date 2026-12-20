/**
 * Two-section flight — frame budget bench.
 *
 * Measures the hero <-> grid transition as the user feels it: one decisive
 * gesture, then ~1s of frames.
 *
 * Three independent passes so instrumentation never contaminates timing:
 *   timing  — rAF timestamps only (zero DOM reads, no forced layout), plus
 *             long tasks and LoAF. This is the only source of frame stats.
 *   trace   — presented-offset curve (first grid row rect) on a fresh page;
 *             defines the motion span and proves what the eye saw.
 *   shots   — takeoff / mid / landing screenshots (KTAB_SHOTS=1).
 *
 * Driver-agnostic: the presented offset comes from the row's rect, so the
 * same numbers exist whether the flight animates scrollTop (before) or a
 * composited stage transform (after).
 *
 * Usage (Node, not Bun — Playwright CDP pipe hangs under Bun on Windows):
 *   node bench-section-flight-frames.mjs <label> [desktop|tablet|mobile] [cpuRate]
 *   node bench-section-flight-frames.mjs after desktop 4
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildInteractionSeed,
	launchExtension,
	openNewtab,
} from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const profileName = process.argv[3] ?? "desktop";
const cpuRate = Number(process.argv[4] ?? 4);
const shots = process.env.KTAB_SHOTS === "1";

const PROFILES = {
	desktop: { width: 1440, height: 900, dsf: 1, mobile: false },
	tablet: { width: 820, height: 1180, dsf: 2, mobile: true },
	mobile: { width: 412, height: 915, dsf: 2.6, mobile: true },
};

const profile = PROFILES[profileName];
if (!profile) throw new Error(`unknown profile ${profileName}`);

function buildSeed() {
	const seed = buildInteractionSeed();
	const folders = [];
	const itemOrder = { __root__: [] };
	const cards = [];
	let seq = 0;
	for (let f = 0; f < 4; f += 1) {
		const id = `folder-${f + 1}`;
		folders.push({ id, name: `Folder ${f + 1}`, order: f, parentId: null });
		itemOrder[id] = [];
		itemOrder.__root__.push(`folder:${id}`);
		for (let c = 0; c < 12; c += 1) {
			seq += 1;
			cards.push({
				id: `card-${seq}`,
				folderId: id,
				title: `Bookmark ${seq}`,
				url: `https://example.com/${seq}`,
				favicon: null,
				thumbId: null,
				order: c,
				titleSource: null,
				origin: "local",
				capturedAt: null,
			});
			itemOrder[id].push(`card:${seq}`);
		}
	}
	seed.state.folders = folders;
	seed.state.cards = cards;
	seed.state.itemOrder = itemOrder;
	seed.state.activeFolderId = "folder-1";
	seed.state.settings.twoSectionLayout = true;
	return seed;
}

/** Pass 1: pure frame cadence. No DOM reads, so no forced layout. */
const TIMING_RECORDER = () => {
	const rec = { frames: [], longTasks: [], loaf: [], raf: null, t0: 0 };
	window.__flightTiming = rec;
	rec.stop = () => {
		rec.stopped = true;
		if (rec.raf) cancelAnimationFrame(rec.raf);
		rec.raf = null;
	};
	const loop = (t) => {
		if (rec.stopped) return;
		if (!rec.t0) rec.t0 = t;
		rec.frames.push(Math.round((t - rec.t0) * 100) / 100);
		rec.raf = requestAnimationFrame(loop);
	};
	rec.raf = requestAnimationFrame(loop);
	try {
		new PerformanceObserver((list) => {
			for (const e of list.getEntries())
				rec.longTasks.push({
					t: Math.round(e.startTime),
					dur: Math.round(e.duration),
				});
		}).observe({ type: "longtask", buffered: false });
	} catch {}
	try {
		new PerformanceObserver((list) => {
			for (const e of list.getEntries())
				rec.loaf.push({
					t: Math.round(e.startTime),
					dur: Math.round(e.duration),
					blocking: Math.round(e.blockingDuration ?? 0),
					render: Math.round((e.renderStart ? e.duration - (e.renderStart - e.startTime) : 0) * 10) / 10,
					styleLayout: Math.round(
						(e.styleAndLayoutStart ? e.duration - (e.styleAndLayoutStart - e.startTime) : 0) * 10,
					) / 10,
					scripts: (e.scripts ?? []).map((s) => Math.round(s.duration)),
				});
		}).observe({ type: "long-animation-frame", buffered: false });
	} catch {}
	return true;
};

/** Pass 2: presented-offset curve. Never used for frame statistics. */
const TRACE_RECORDER = () => {
	const rec = { frames: [], raf: null, t0: 0 };
	window.__flightTrace = rec;
	rec.stop = () => {
		rec.stopped = true;
		if (rec.raf) cancelAnimationFrame(rec.raf);
		rec.raf = null;
	};
	const row = () => {
		const cell = document.querySelector("[data-marquee-id]");
		return cell instanceof HTMLElement
			? Math.round(cell.getBoundingClientRect().top * 10) / 10
			: null;
	};
	const loop = (t) => {
		if (rec.stopped) return;
		if (!rec.t0) rec.t0 = t;
		rec.frames.push({
			t: Math.round((t - rec.t0) * 10) / 10,
			row: row(),
			grid: document
				.querySelector("[data-speed-dial-frame]")
				?.getAttribute("data-grid-section"),
			stuck: document
				.querySelector(".speed-dial-search-anchor")
				?.hasAttribute("data-stuck-anchor")
				? "true"
				: "false",
			y: document.querySelector("[data-speed-dial-scroll]")?.scrollTop ?? null,
		});
		rec.raf = requestAnimationFrame(loop);
	};
	rec.raf = requestAnimationFrame(loop);
	return true;
};

function summarize(frames) {
	if (frames.length < 3) return { frames: frames.length, note: "too few frames" };
	const d = [];
	for (let i = 1; i < frames.length; i += 1) {
		const dt = frames[i] - frames[i - 1];
		if (dt > 0) d.push(dt);
	}
	const sorted = d.slice().sort((a, b) => a - b);
	const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
	const over = (ms) => d.filter((x) => x > ms).length;
	const dropped = d.reduce(
		(sum, x) => sum + Math.max(0, Math.round(x / 8.34) - 1),
		0,
	);
	return {
		frames: d.length + 1,
		p50: Math.round(q(0.5) * 10) / 10,
		p95: Math.round(q(0.95) * 10) / 10,
		max: Math.round(sorted[sorted.length - 1] * 10) / 10,
		avg: Math.round((d.reduce((a, b) => a + b, 0) / d.length) * 10) / 10,
		over8_3: over(8.34),
		over16_7: over(16.7),
		over33: over(33.4),
		dropped,
		effectiveFps: Math.round((1000 / (d.reduce((a, b) => a + b, 0) / d.length)) * 10) / 10,
	};
}

function motionSpan(trace) {
	let first = -1;
	let last = -1;
	for (let i = 1; i < trace.length; i += 1) {
		const a = trace[i - 1].row;
		const b = trace[i].row;
		if (a === null || b === null) continue;
		if (Math.abs(b - a) > 0.5) {
			if (first < 0) first = i - 1;
			last = i;
		}
	}
	if (first < 0) return { startMs: null, endMs: null };
	return { startMs: trace[first].t, endMs: trace[last].t };
}

const { context, extensionId } = await launchExtension({ headless: true });

async function prepare() {
	const page = await openNewtab(context, extensionId, { seed: buildSeed() });
	const session = await context.newCDPSession(page);
	await session.send("Emulation.setDeviceMetricsOverride", {
		width: profile.width,
		height: profile.height,
		deviceScaleFactor: profile.dsf,
		mobile: profile.mobile,
	});
	if (profile.mobile)
		await session.send("Emulation.setTouchEmulationEnabled", {
			enabled: true,
			maxTouchPoints: 5,
		});
	await session.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
	await page.waitForTimeout(1500);
	return { page, session };
}

async function gesture(page, session) {
	if (profile.mobile) {
		// Long enough to cross the transit midpoint on every profile even
		// when CPU throttling stretches the dispatch cadence (a marginal
		// 0.48·h drag on tablet could settle back to the hero and make the
		// before/after comparison meaningless).
		const cx = Math.round(profile.width / 2);
		const fromY = Math.round(profile.height * 0.88);
		const toY = Math.round(profile.height * 0.12);
		const steps = 14;
		await session.send("Input.dispatchTouchEvent", {
			type: "touchStart",
			touchPoints: [{ x: cx, y: fromY, id: 1 }],
		});
		for (let i = 1; i <= steps; i += 1) {
			await session.send("Input.dispatchTouchEvent", {
				type: "touchMove",
				touchPoints: [{ x: cx, y: fromY + ((toY - fromY) * i) / steps, id: 1 }],
			});
			await page.waitForTimeout(12);
		}
		await session.send("Input.dispatchTouchEvent", {
			type: "touchEnd",
			touchPoints: [],
		});
		return;
	}
	const cx = Math.round(profile.width / 2);
	const cy = Math.round(profile.height / 2);
	for (let i = 0; i < 6; i += 1) {
		await session.send("Input.dispatchMouseEvent", {
			type: "mouseWheel",
			x: cx,
			y: cy,
			deltaX: 0,
			deltaY: 120,
		});
	}
}

const stateNow = (page) =>
	page.evaluate(() => {
		const sc = document.querySelector("[data-speed-dial-scroll]");
		const grid = document.querySelector('[data-home-section="grid"]');
		const hero = document.querySelector('[data-home-section="hero"]');
		const cell = document.querySelector("[data-marquee-id]");
		const frame = document.querySelector("[data-speed-dial-frame]");
		const inner = document.querySelector("[data-speed-dial-app-toolbar]")
			?.firstElementChild;
		return {
			scrollTop: sc ? Math.round(sc.scrollTop * 10) / 10 : null,
			gridTop: grid ? Math.round(grid.getBoundingClientRect().top) : null,
			heroTop: hero ? Math.round(hero.getBoundingClientRect().top) : null,
			rowTop: cell ? Math.round(cell.getBoundingClientRect().top) : null,
			gridSection: frame?.getAttribute("data-grid-section"),
			stuck: document
				.querySelector(".speed-dial-search-anchor")
				?.hasAttribute("data-stuck-anchor")
				? "true"
				: "false",
			toolbarOpacity: inner ? getComputedStyle(inner).opacity : null,
			viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
		};
	});

// ── Pass 1: frame cadence ────────────────────────────────────────────────
const { page, session } = await prepare();
await session.send("Performance.enable");
const metricsNow = async () => {
	const { metrics } = await session.send("Performance.getMetrics");
	return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
};
const before = await stateNow(page);
await page.evaluate(TIMING_RECORDER);
const m0 = await metricsNow();
await gesture(page, session);
await page.waitForTimeout(1000);
const m1 = await metricsNow();
const raw = await page.evaluate(() => {
	const rec = window.__flightTiming;
	rec.stop();
	return { frames: rec.frames, longTasks: rec.longTasks, loaf: rec.loaf };
});
const after = await stateNow(page);

const metricDiff = {};
for (const key of [
	"TaskDuration",
	"ScriptDuration",
	"LayoutDuration",
	"RecalcStyleDuration",
	"LayoutCount",
	"RecalcStyleCount",
]) {
	metricDiff[key] = Math.round(((m1[key] ?? 0) - (m0[key] ?? 0)) * 1000) / 1000;
}

// ── Pass 2: presented-offset trace (fresh page, never for stats) ─────────
const { page: tracePage, session: traceSession } = await prepare();
await tracePage.evaluate(TRACE_RECORDER);
await gesture(tracePage, traceSession);
await tracePage.waitForTimeout(1000);
const traceRaw = await tracePage.evaluate(() => {
	const rec = window.__flightTrace;
	rec.stop();
	return rec.frames;
});
const traceEnd = await stateNow(tracePage);
const span = motionSpan(traceRaw);

const result = {
	label,
	profile: profileName,
	cpuRate,
	before,
	after,
	all: summarize(raw.frames),
	motionSpanMs:
		span.startMs === null ? null : Math.round(span.endMs - span.startMs),
	longTasks: raw.longTasks,
	loaf: raw.loaf,
	metrics: metricDiff,
	traceEnd,
	trace: traceRaw
		.filter((_, i) => i % Math.max(1, Math.round(traceRaw.length / 26)) === 0)
		.map((f) => ({ t: f.t, row: f.row, s: f.stuck === "true" ? 1 : 0 })),
};

if (shots) {
	const shotDir = path.join(__dirname, "results", "shots", `flight-${label}-${profileName}-cpu${cpuRate}`);
	fs.mkdirSync(shotDir, { recursive: true });
	const { page: shotPage, session: shotSession } = await prepare();
	const snap = async (name) =>
		shotPage.screenshot({ path: path.join(shotDir, `${name}.png`) });
	await snap("000-takeoff");
	const t0 = Date.now();
	await gesture(shotPage, shotSession);
	for (const at of [140, 280, 440, 760]) {
		const wait = at - (Date.now() - t0);
		if (wait > 0) await shotPage.waitForTimeout(wait);
		await snap(`${String(at).padStart(3, "0")}ms`);
	}
	await shotPage.waitForTimeout(500);
	await snap("zzz-landed");
	result.shots = shotDir;
	await shotPage.close();
}

// ── Pass 3: CPU profile attribution (optional) ───────────────────────────
if (process.env.KTAB_PROFILE === "1") {
	const { page: profPage, session: profSession } = await prepare();
	await profSession.send("Profiler.enable");
	await profSession.send("Profiler.setSamplingInterval", { interval: 400 });
	await profSession.send("Profiler.start");
	const t0 = Date.now();
	await gesture(profPage, profSession);
	await profPage.waitForTimeout(900);
	const { profile } = await profSession.send("Profiler.stop");
	const byId = new Map(profile.nodes.map((n) => [n.id, n]));
	const self = new Map();
	const total = new Map();
	const parent = new Map();
	for (const n of profile.nodes)
		for (const c of n.children ?? []) parent.set(c, n.id);
	let profileStart = 0;
	// timeDeltas[i] is the delta before samples[i].
	let t = profile.startTime;
	for (let i = 0; i < profile.samples.length; i += 1) {
		t += profile.timeDeltas[i] ?? 0;
		const node = byId.get(profile.samples[i]);
		if (!node) continue;
		const f = node.callFrame;
		const name = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}`;
		self.set(name, (self.get(name) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
	}
	const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24);
	result.profile = { samples: profile.samples.length, top: top.map(([k, v]) => [k, Math.round(v)]) };
}

const outDir = path.join(__dirname, "results");
fs.mkdirSync(outDir, { recursive: true });
const tag = `${profileName}-cpu${cpuRate}`;
const file = path.join(outDir, `section-flight-${label}-${tag}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2));

const compact = {
	label,
	profile: profileName,
	cpuRate,
	all: result.all,
	motionSpanMs: result.motionSpanMs,
	longTasks: raw.longTasks.map((t) => t.dur),
	metrics: metricDiff,
	after,
};
console.log(JSON.stringify(compact, null, 2));
console.log(`saved ${file}`);
await context.close();
