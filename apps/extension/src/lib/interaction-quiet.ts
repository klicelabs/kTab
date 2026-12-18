/**
 * Interaction-quiet gate for non-critical background work (icon resolution).
 *
 * Icon probes finish with DOMParser / image decode / canvas work on the main
 * thread. Landing that work inside a section gesture, a flight frame, or the
 * first moments after a landing turns an otherwise idle upgrade into a missed
 * frame. Heavy continuations await this helper, which treats DOM inputs and
 * the frame's data-section-flying flag as activity and resolves only after a
 * genuinely quiet window. Tests (no DOM frame, no recent input) resolve
 * immediately.
 */
const QUIET_MS = 800;
const POLL_MS = 80;
const FLIGHT_SELECTOR = '[data-speed-dial-frame][data-section-flying="true"]';

let installed = false;
let lastActivityAt = Number.NEGATIVE_INFINITY;

export function noteInteractionActivity(): void {
	if (typeof performance === "undefined") return;
	lastActivityAt = performance.now();
}

function install(): void {
	if (installed || typeof window === "undefined") return;
	installed = true;
	for (const type of [
		"pointerdown",
		"touchstart",
		"wheel",
		"keydown",
		"scroll",
	]) {
		window.addEventListener(type, noteInteractionActivity, {
			capture: true,
			passive: true,
		});
	}
}

install();

function flightActive(): boolean {
	if (typeof document === "undefined") return false;
	const frame = document.querySelector(FLIGHT_SELECTOR);
	if (!frame) return false;
	// While flying, keep the quiet clock at "now" so the window starts after
	// the landing rather than at the last wheel/touch event.
	noteInteractionActivity();
	return true;
}

export function waitForInteractionQuiet(quietMs = QUIET_MS): Promise<void> {
	if (typeof window === "undefined" || typeof document === "undefined") {
		return Promise.resolve();
	}
	install();
	const ready = () =>
		!flightActive() && performance.now() - lastActivityAt >= quietMs;
	if (ready()) return Promise.resolve();
	return new Promise((resolve) => {
		const tick = () => {
			if (ready()) resolve();
			else setTimeout(tick, POLL_MS);
		};
		setTimeout(tick, POLL_MS);
	});
}
