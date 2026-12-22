/**
 * Read-only device icon-cache dump via CDP (visible kTab page only).
 * Reports: macOSicons settings booleans (never the key), quick-link URLs,
 * icon-cache records for the named domains, and the setup mirror's
 * quickLinks. Run: adb forward tcp:9222 localabstract:chrome_devtools_remote &&
 *      node scripts/device-cdp-icons.mjs
 */
const EXPR = `(async () => {
  const out = {};
  const wanted = ["mail.google.com", "google.com", "music.youtube.com", "youtube.com", "m.youtube.com", "chatgpt.com", "chat.openai.com", "openai.com", "github.com"];
  try {
    const s = await chrome.storage.local.get("ktab-macosicons-settings");
    const v = s["ktab-macosicons-settings"];
    out.macosicons = v ? { enabled: v.enabled === true, hasKey: typeof v.apiKey === "string" && v.apiKey.length > 0 } : null;
  } catch (e) { out.macosicons = { error: String(e) }; }
  try {
    const raw = localStorage.getItem("setup-snapshot");
    const p = raw ? JSON.parse(raw) : null;
    out.quickLinks = (p?.settings?.quickLinks?.items ?? []).map((q) => ({ label: q.label, url: q.url }));
    out.dialLayout = p?.settings?.dialLayout;
  } catch (e) { out.quickLinks = { error: String(e) }; }
  try {
    const snapRaw = localStorage.getItem("ktab-icon-cache-snapshot");
    const snap = snapRaw ? JSON.parse(snapRaw) : {};
    out.mirrorRecords = Object.fromEntries(wanted.filter((d) => snap[d]).map((d) => [d, snap[d]]));
    out.mirrorTotal = Object.keys(snap).length;
  } catch (e) { out.mirrorRecords = { error: String(e) }; }
  try {
    const data = await chrome.storage.local.get("ktab-icon-cache");
    const env = data["ktab-icon-cache"];
    const records = env?.state?.records ?? {};
    out.cacheRecords = Object.fromEntries(wanted.filter((d) => records[d]).map((d) => [d, records[d]]));
    out.cacheTotal = Object.keys(records).length;
  } catch (e) { out.cacheRecords = { error: String(e) }; }
  return JSON.stringify(out, null, 1);
})()`;

const targets = await (await fetch("http://127.0.0.1:9222/json")).json();
const pages = targets.filter((t) => t.type === "page" && t.title === "Spots");
for (const page of pages) {
	const ws = new WebSocket(page.webSocketDebuggerUrl);
	await new Promise((res, rej) => {
		ws.onopen = res;
		ws.onerror = rej;
	});
	const vis = await new Promise((resolve) => {
		const onmsg = (ev) => {
			const m = JSON.parse(ev.data);
			if (m.id === 1) {
				ws.removeEventListener("message", onmsg);
				resolve(m.result?.result?.value);
			}
		};
		ws.addEventListener("message", onmsg);
		ws.send(
			JSON.stringify({
				id: 1,
				method: "Runtime.evaluate",
				params: { expression: "document.visibilityState", returnByValue: true },
			}),
		);
	});
	if (vis !== "visible") {
		ws.close();
		continue;
	}
	const msg = await new Promise((resolve) => {
		const onmsg = (ev) => {
			const m = JSON.parse(ev.data);
			if (m.id === 2) {
				ws.removeEventListener("message", onmsg);
				resolve(m);
			}
		};
		ws.addEventListener("message", onmsg);
		ws.send(
			JSON.stringify({
				id: 2,
				method: "Runtime.evaluate",
				params: { expression: EXPR, returnByValue: true, awaitPromise: true },
			}),
		);
	});
	ws.close();
	console.log(msg.result?.result?.value ?? JSON.stringify(msg).slice(0, 1000));
	break;
}
