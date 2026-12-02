/**
 * One registration and one refresh point for every landing scroll stage.
 *
 * Each stage pins itself from its own effect, and every pin adds a spacer to the
 * page. ScrollTrigger measures start/end at creation time, so a pin created
 * later shifts every pin below it. Registering the plugin once and refreshing
 * after layout (including fonts and the other stages' spacers) keeps all three
 * stages measured against the final page.
 */
type ScrollModules = {
	gsap: typeof import("gsap").gsap;
	ScrollTrigger: typeof import("gsap/ScrollTrigger").ScrollTrigger;
};

let loader: Promise<ScrollModules> | null = null;

export function loadScrollStage(): Promise<ScrollModules> {
	loader ??= Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
		([gsapModule, triggerModule]) => {
			const { gsap } = gsapModule;
			const { ScrollTrigger } = triggerModule;
			gsap.registerPlugin(ScrollTrigger);
			return { gsap, ScrollTrigger };
		},
	);
	return loader;
}

/** Re-measures every trigger after this frame, once fonts and pins have settled. */
export function refreshScrollStage(ScrollTrigger: ScrollModules["ScrollTrigger"]) {
	const frame = requestAnimationFrame(() => {
		void Promise.resolve(document.fonts?.ready).then(() => {
			ScrollTrigger.refresh();
		});
	});
	return () => cancelAnimationFrame(frame);
}
