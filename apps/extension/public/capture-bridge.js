/**
 * Firefox capture helper for the inert capture.html anchor tab.
 *
 * Firefox only exposes tabs.captureTab when the extension has the literal
 * `<all_urls>` host permission at document initialisation. `<all_urls>` is an
 * optional permission granted from the refresh click, so the long-lived
 * background page may lack captureTab even after the grant; this anchor page
 * is created as a fresh extension document per batch and therefore has it.
 * The background asks this page to run tabs.captureTab for the inactive lane
 * tab (token-protected so only the owning anchor answers). No-op on Chromium,
 * where captureTab is not part of the API.
 */
(() => {
	const api = globalThis.browser;
	if (!api?.tabs?.captureTab || !api.runtime?.onMessage) return;
	const ownToken = location.hash.replace(/^#/, "");
	if (!ownToken) return;
	api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
		if (
			message?.type !== "ktab:capture-tab" ||
			message.token !== ownToken ||
			typeof message.tabId !== "number"
		) {
			return undefined;
		}
		const options = message.options ?? { format: "jpeg", quality: 82 };
		Promise.resolve()
			.then(() => api.tabs.captureTab(message.tabId, options))
			.then(
				(dataUrl) => sendResponse({ ok: true, dataUrl }),
				(error) => sendResponse({ ok: false, error: String(error) }),
			);
		return true;
	});
})();
