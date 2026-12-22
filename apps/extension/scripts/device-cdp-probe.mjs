/**
 * Read-only CDP state probe for the device cold-start bug.
 * Lists every kTab page target exposed by the browser and dumps facts:
 * DOM cells per pager slide, CTA presence, active pill, localStorage
 * mirror shape, and the persisted envelope keys. No navigation, no writes.
 * Run: adb forward tcp:9222 localabstract:chrome_devtools_remote &&
 *      node scripts/device-cdp-probe.mjs
 */
const EXPR = `(() => {
  const stage = document.querySelector("[data-folder-pager-stage]");
  const slides = stage ? [...stage.children[0].children].map((slide) => ({
    neighbor: slide.getAttribute("data-folder-pager-neighbor"),
    cells: slide.querySelectorAll("[data-marquee-id]").length,
    folderId: slide.querySelector("[data-tab-id]")?.getAttribute("data-tab-id") ?? null,
  })) : [];
  const activePill = document.querySelector("[data-tab-id][aria-selected='true']")?.textContent?.trim()
    ?? document.querySelector("[data-active='true']")?.textContent?.trim() ?? null;
  const cta = [...document.querySelectorAll("button")].some((b) => (b.textContent ?? "").includes("Add a link"));
  let mirror = null;
  try {
    const raw = localStorage.getItem("setup-snapshot");
    if (raw) {
      const p = JSON.parse(raw);
      const byFolder = {};
      for (const c of p.cards ?? []) byFolder[c.folderId] = (byFolder[c.folderId] ?? 0) + 1;
      mirror = {
        folders: (p.folders ?? []).map((f) => f.name),
        cardsTotal: (p.cards ?? []).length,
        cardsByFolder: byFolder,
        activeFolderId: p.activeFolderId,
        itemOrderKeys: Object.keys(p.itemOrder ?? {}).length,
        bytes: raw.length,
      };
    }
  } catch (e) { mirror = { error: String(e) }; }
  return JSON.stringify({
    href: location.href,
    ageMs: Math.round(performance.now()),
    visibility: document.visibilityState,
    slides,
    activePill,
    cta,
    pills: [...document.querySelectorAll("[data-tab-id]")].map((el) => el.textContent?.trim()),
    mirror,
  });
})()`;

const targets = await (await fetch("http://127.0.0.1:9222/json")).json();
const pages = targets.filter((t) => t.type === "page" && t.title === "Spots");
console.log(`Spots pages: ${pages.length}`);
for (const page of pages) {
	const ws = new WebSocket(page.webSocketDebuggerUrl);
	await new Promise((res, rej) => {
		ws.onopen = res;
		ws.onerror = rej;
	});
	const result = await new Promise((resolve) => {
		const onmsg = (ev) => {
			const msg = JSON.parse(ev.data);
			if (msg.id === 1) {
				ws.removeEventListener("message", onmsg);
				resolve(msg);
			}
		};
		ws.addEventListener("message", onmsg);
		ws.send(
			JSON.stringify({
				id: 1,
				method: "Runtime.evaluate",
				params: { expression: EXPR, returnByValue: true },
			}),
		);
	});
	ws.close();
	const value = result.result?.result?.value;
	console.log(`--- ${page.id} ---`);
	console.log(value ?? JSON.stringify(result, null, 1).slice(0, 800));
}
