/**
 * Read-only storage dump from the visible kTab page via CDP:
 * mirror shape, chrome.storage envelope shape, IndexedDB tree shape —
 * counts by folder only, never card contents/URLs.
 * Run: node scripts/device-cdp-storage-dump.mjs
 */
const EXPR = `(async () => {
  const out = {};
  // Mirror
  try {
    const raw = localStorage.getItem("setup-snapshot");
    const p = raw ? JSON.parse(raw) : null;
    out.mirror = p ? {
      activeFolderId: p.activeFolderId,
      folders: (p.folders ?? []).map((f) => ({ id: f.id.slice(0,8), name: f.name, parent: f.parentId ? f.parentId.slice(0,8) : null })),
      cardsTotal: (p.cards ?? []).length,
      itemOrder: Object.fromEntries(Object.entries(p.itemOrder ?? {}).map(([k, v]) => [k.slice(0,8), Array.isArray(v) ? v.length : typeof v])),
    } : null;
  } catch (e) { out.mirror = { error: String(e) }; }
  // chrome.storage envelope (compacted by design)
  try {
    const data = await chrome.storage.local.get(["perch-setup"]);
    const env = data["perch-setup"] ? JSON.parse(data["perch-setup"]) : null;
    const st = env?.state;
    out.envelope = st ? {
      activeFolderId: st.activeFolderId,
      folders: (st.folders ?? []).length,
      cards: (st.cards ?? []).length,
      itemOrderKeys: Object.keys(st.itemOrder ?? {}).length,
      version: env.version,
    } : null;
  } catch (e) { out.envelope = { error: String(e) }; }
  // IndexedDB databases + tree
  try {
    const dbs = await indexedDB.databases();
    out.databases = dbs.map((d) => d.name);
    const name = dbs.find((d) => /ktab|perch|bookmark/i.test(d.name))?.name;
    if (name) {
      const tree = await new Promise((res, rej) => {
        const open = indexedDB.open(name);
        open.onerror = () => rej(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const stores = [...db.objectStoreNames];
          const tx = db.transaction(stores, "readonly");
          const got = {};
          let pending = stores.length;
          if (!pending) { db.close(); res(got); return; }
          for (const s of stores) {
            const req = tx.objectStore(s).getAll();
            req.onsuccess = () => {
              const all = req.result;
              got[s] = Array.isArray(all) ? { count: all.length, sampleKeys: all[0] ? Object.keys(all[0]) : [] } : typeof all;
              // Tree snapshot shape: look for folders/cards/itemOrder fields.
              const first = Array.isArray(all) ? all[0] : null;
              if (first && typeof first === "object") {
                for (const k of ["folders", "cards", "itemOrder"]) {
                  if (k in first) {
                    const v = first[k];
                    got[s + "." + k] = Array.isArray(v) ? { len: v.length } : (v && typeof v === "object" ? { keys: Object.keys(v).slice(0, 20), lens: Object.fromEntries(Object.entries(v).slice(0, 20).map(([kk, vv]) => [kk.slice(0,8), Array.isArray(vv) ? vv.length : typeof vv])) } : typeof v);
                  }
                }
              }
              if (--pending === 0) { db.close(); res(got); }
            };
            req.onerror = () => { got[s] = { error: String(req.error) }; if (--pending === 0) { db.close(); res(got); } };
          }
        };
      });
      out.idbTree = tree;
    }
  } catch (e) { out.idb = { error: String(e) }; }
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
	const msg = await new Promise((resolve) => {
		const onmsg = (ev) => {
			const m = JSON.parse(ev.data);
			if (m.id === 1) {
				ws.removeEventListener("message", onmsg);
				resolve(m);
			}
		};
		ws.addEventListener("message", onmsg);
		ws.send(
			JSON.stringify({
				id: 1,
				method: "Runtime.evaluate",
				params: { expression: EXPR, returnByValue: true, awaitPromise: true },
			}),
		);
	});
	ws.close();
	console.log(`--- ${page.id} ---`);
	console.log(msg.result?.result?.value ?? JSON.stringify(msg).slice(0, 1000));
}
