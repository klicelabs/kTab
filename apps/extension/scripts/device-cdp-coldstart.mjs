/**
 * Device cold-start timeline via CDP (read-only except the reload itself).
 * Finds the VISIBLE kTab page, reloads it, then polls DOM state every
 * 300ms for 12s WITHOUT any folder switch:
 *   current-slide cells, neighbour cells, CTA presence, pill count,
 *   mirror shape (first poll only).
 * Run: adb forward tcp:9222 localabstract:chrome_devtools_remote &&
 *      node scripts/device-cdp-coldstart.mjs
 */
const STATE_EXPR = `(() => {
  const stage = document.querySelector("[data-folder-pager-stage]");
  const track = stage?.firstElementChild;
  const slides = track ? [...track.children].map((slide) => ({
    neighbor: slide.getAttribute("data-folder-pager-neighbor"),
    cells: slide.querySelectorAll("[data-marquee-id]").length,
  })) : [];
  const cta = [...document.querySelectorAll("button")].some((b) => (b.textContent ?? "").includes("Add a link"));
  return JSON.stringify({
    t: Math.round(performance.now()),
    vis: document.visibilityState,
    slides,
    cta,
    pills: document.querySelectorAll("[data-tab-id]").length,
  });
})()`;

async function connect(wsUrl) {
	const ws = new WebSocket(wsUrl);
	await new Promise((res, rej) => {
		ws.onopen = res;
		ws.onerror = rej;
	});
	let nextId = 1;
	const pending = new Map();
	ws.addEventListener("message", (ev) => {
		const msg = JSON.parse(ev.data);
		if (msg.id && pending.has(msg.id)) {
			pending.get(msg.id)(msg);
			pending.delete(msg.id);
		}
	});
	const send = (method, params = {}) =>
		new Promise((resolve) => {
			const id = nextId++;
			pending.set(id, resolve);
			ws.send(JSON.stringify({ id, method, params }));
		});
	const evaluate = async (expression) => {
		const msg = await send("Runtime.evaluate", {
			expression,
			returnByValue: true,
		});
		return msg.result?.result?.value;
	};
	return { ws, send, evaluate };
}

const targets = await (await fetch("http://127.0.0.1:9222/json")).json();
const pages = targets.filter((t) => t.type === "page" && t.title === "Spots");
let conn = null;
let visibleId = null;
for (const page of pages) {
	const c = await connect(page.webSocketDebuggerUrl);
	const vis = await c.evaluate("document.visibilityState");
	console.log(`page ${page.id} visibility=${vis}`);
	if (vis === "visible") {
		conn = c;
		visibleId = page.id;
	} else {
		c.ws.close();
	}
}
if (!conn) {
	console.log("no visible Spots page");
	process.exit(1);
}
console.log(`reloading visible page ${visibleId}...`);
await conn.evaluate("location.reload(); 'reloading'");
const t0 = Date.now();
let lastKey = "";
const timeline = [];
while (Date.now() - t0 < 12000) {
	await new Promise((r) => setTimeout(r, 300));
	let raw;
	try {
		raw = await conn.evaluate(STATE_EXPR);
	} catch {
		continue;
	}
	if (!raw) continue;
	const state = JSON.parse(raw);
	const key = JSON.stringify([state.slides, state.cta, state.pills]);
	if (key !== lastKey) {
		lastKey = key;
		const rec = { wallMs: Date.now() - t0, ...state };
		timeline.push(rec);
		console.log(JSON.stringify(rec));
	}
}
console.log("timeline transitions:", timeline.length);
conn.ws.close();
