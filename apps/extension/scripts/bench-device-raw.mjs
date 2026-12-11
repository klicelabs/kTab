/** Raw CDP device probe (diagnostic): cold-start flash timeline + pill flip timing on Galaxy/Vivaldi.
 * Reuses an existing newtab target (Vivaldi refuses Target.createTarget). */
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("scripts/results/device");
fs.mkdirSync(OUT, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const extId = process.argv[2] ?? "mjnngcelbjoeeilaccjmolhcceinhnke";

class CDP {
	constructor(ws) {
		this.ws = ws;
		this.seq = 0;
		this.pending = new Map();
		ws.onmessage = (ev) => {
			const m = JSON.parse(ev.data);
			if (m.id && this.pending.has(m.id)) {
				this.pending.get(m.id)(m);
				this.pending.delete(m.id);
			}
		};
	}
	send(method, params, sessionId) {
		const id = ++this.seq;
		return new Promise((res) => {
			this.pending.set(id, res);
			this.ws.send(
				JSON.stringify({
					id,
					method,
					params,
					...(sessionId ? { sessionId } : {}),
				}),
			);
		});
	}
	async eval(sessionId, expr) {
		const out = await this.send(
			"Runtime.evaluate",
			{ expression: expr, returnByValue: true, awaitPromise: true },
			sessionId,
		);
		if (out.result?.exceptionDetails)
			throw new Error(
				JSON.stringify(out.result.exceptionDetails).slice(0, 300),
			);
		return out.result?.result?.value;
	}
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const version = await (
	await fetch("http://localhost:9222/json/version")
).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((res, rej) => {
	ws.onopen = res;
	ws.onerror = rej;
});
const browser = new CDP(ws);
const targets = (
	await browser.send("Target.getTargets")
).result.targetInfos.filter((t) => t.type === "page");
console.log(
	"targets:",
	targets.map((t) => t.url),
);
const host =
	targets.find((t) => t.url === "chrome://newtab/") ??
	targets.find(
		(t) => /newtab/.test(t.url) && !t.url.includes("chrome-extension"),
	);
if (!host) {
	console.log("no newtab target to reuse");
	process.exit(2);
}
await browser
	.send("Target.activateTarget", { targetId: host.targetId })
	.catch(() => null);
await wait(900);
const sess = (
	await browser.send("Target.attachToTarget", {
		targetId: host.targetId,
		flatten: true,
	})
).result.sessionId;
await browser.send("Page.enable", {}, sess);
await browser.send("Runtime.enable", {}, sess);

const RECORDER = `
(() => {
	const rec = (window.__ktabCold = { paints: [], bg: [], cells: [], pill: [], longs: [], marks: [] });
	try { new PerformanceObserver((l) => { for (const e of l.getEntries()) rec.paints.push({ n: e.name, t: Math.round(e.startTime) }); }).observe({ type: "paint", buffered: true }); } catch {}
	try { new PerformanceObserver((l) => { for (const e of l.getEntries()) rec.longs.push({ t: Math.round(e.startTime), d: Math.round(e.duration) }); }).observe({ type: "longtask", buffered: true }); } catch {}
	const sample = () => {
		const bgEl = document.getElementById("bg-layer");
		const sig = bgEl ? getComputedStyle(bgEl).backgroundImage.slice(0, 90) : "";
		const lb = rec.bg[rec.bg.length - 1];
		if (!lb || lb.sig !== sig) rec.bg.push({ t: Math.round(performance.now()), sig });
		const n = document.querySelectorAll("[data-marquee-id]").length;
		const lc = rec.cells[rec.cells.length - 1];
		if (!lc || lc.n !== n) rec.cells.push({ t: Math.round(performance.now()), n });
		const pid = document.querySelector('[data-tab-id][aria-selected="true"]')?.getAttribute("data-tab-id") ?? null;
		const lp = rec.pill[rec.pill.length - 1];
		if (!lp || lp.id !== pid) rec.pill.push({ t: Math.round(performance.now()), id: pid });
	};
	const mo = new MutationObserver(sample);
	const begin = () => { mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "aria-selected"] }); sample(); };
	if (document.documentElement) begin(); else document.addEventListener("DOMContentLoaded", begin);
})();
`;
await browser.send(
	"Page.addScriptToEvaluateOnNewDocument",
	{ source: RECORDER },
	sess,
);
// Vivaldi blocks direct navigation to chrome-extension:// pages
// (ERR_BLOCKED_BY_CLIENT) and refuses Target.createTarget. The supported
// path is the newtab override: with kTab enabled + selected as the
// start-page override, reloading chrome://newtab serves our page.
await browser.send("Page.reload", { ignoreCache: false }, sess);
let marker = false;
for (let i = 0; i < 12 && !marker; i++) {
	await wait(700);
	marker = await browser
		.eval(
			sess,
			`document.querySelector('[data-speed-dial-frame="true"]') !== null`,
		)
		.catch(() => false);
}
console.log("marker:", marker);
if (!marker) {
	const diag = await browser
		.eval(
			sess,
			`({ url: location.href, title: document.title, ready: document.readyState, text: (document.body?.innerText ?? "").slice(0, 300) })`,
		)
		.catch((e) => String(e).slice(0, 200));
	console.log("DIAG:", JSON.stringify(diag));
	console.log(
		"KTAB PAGE DID NOT LOAD (kTab not the active newtab override in Vivaldi, or disabled)",
	);
	process.exit(2);
}

// Cold start #2 via reload (recorder persists on this session) + screenshots.
await browser.send("Page.reload", { ignoreCache: false }, sess);
const shots = [];
for (const w of [100, 250, 400, 650, 1100, 2000]) {
	await wait(w);
	const shot = await browser.send(
		"Page.captureScreenshot",
		{ format: "png" },
		sess,
	);
	const file = path.join(OUT, `cold-${stamp}-${shots.length}.png`);
	if (shot.result?.data)
		fs.writeFileSync(file, Buffer.from(shot.result.data, "base64"));
	shots.push(path.basename(file));
}
const cold = await browser.eval(sess, "window.__ktabCold");
console.log("COLD paints:", JSON.stringify(cold?.paints));
console.log("COLD bg:", JSON.stringify(cold?.bg));
console.log("COLD cells:", JSON.stringify(cold?.cells));
console.log("COLD longs:", JSON.stringify(cold?.longs));
fs.writeFileSync(
	path.join(OUT, `cold-${stamp}.json`),
	JSON.stringify({ cold, shots, extId }, null, 2),
);

// Pill flip timing.
await browser.eval(
	sess,
	"window.__ktabCold.pill.length = 0; window.__ktabCold.marks.length = 0;",
);
const box = await browser.eval(
	sess,
	`(() => { const el = document.querySelector("[data-speed-dial-scroll]"); const r = el.getBoundingClientRect(); return { w: r.width, y: r.top + r.height * 0.72 }; })()`,
);
const mark = (m) =>
	browser.eval(
		sess,
		`window.__ktabCold.marks.push({ t: Math.round(performance.now()), m: "${m}" })`,
	);
await mark("down");
await browser.send(
	"Input.dispatchTouchEvent",
	{ type: "touchStart", touchPoints: [{ x: box.w * 0.86, y: box.y, id: 1 }] },
	sess,
);
for (let i = 1; i <= 24; i++) {
	const x = box.w * 0.86 - (box.w * 0.72 * i) / 24;
	await browser.send(
		"Input.dispatchTouchEvent",
		{ type: "touchMove", touchPoints: [{ x, y: box.y, id: 1 }] },
		sess,
	);
	await wait(38);
}
await mark("up");
await browser.send(
	"Input.dispatchTouchEvent",
	{ type: "touchEnd", touchPoints: [] },
	sess,
);
await wait(1400);
const pill = await browser.eval(
	sess,
	`({ pill: window.__ktabCold.pill, marks: window.__ktabCold.marks, longs: window.__ktabCold.longs.slice(-8), active: document.querySelector('[data-tab-id][aria-selected="true"]')?.getAttribute("data-tab-id") })`,
);
console.log("PILL:", JSON.stringify(pill));
fs.writeFileSync(
	path.join(OUT, `pill-${stamp}.json`),
	JSON.stringify(pill, null, 2),
);
console.log("saved", stamp, shots.join(","));
process.exit(0);
