import { KTAB_GLASS_SURFACE_CLASS } from "@ktab/ui/lib/glass-variants";
import type {
	GlassScene,
	GlassSurfaceHandle,
	SurfaceOptions,
} from "@moerat/liquid-glass";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";

/**
 * The one live `@moerat/liquid-glass` scene for the current page, provided by
 * `KtabGlassScene` (product/glass-scene.tsx). Null outside a scene (Flat
 * mode, the popup page, tests): registration is then inert and every surface
 * keeps its CSS fallback material.
 */
export type KtabGlassSceneHandle = GlassScene;
export type KtabGlassSurfaceHandle = GlassSurfaceHandle;
export type KtabGlassSurfaceOptions = SurfaceOptions;

export const KtabGlassSceneContext = createContext<GlassScene | null>(null);

export function useKtabGlassScene(): GlassScene | null {
	return useContext(KtabGlassSceneContext);
}

/**
 * Corner-rounding bridge: AppearanceProvider writes `data-ktab-corner` on the
 * document root, which re-resolves the `--shape-*` tokens. A registered lib
 * surface caches its radii until told to re-read them, so every registered
 * surface subscribes here and drops its cached radius (radius: undefined) when
 * the attribute changes. One observer, every surface — widgets, cards tiles,
 * menus, search, toolbar and the settings sidebar all follow the user's
 * Corner rounding choice live.
 */
const radiusRefreshListeners = new Set<() => void>();
let cornerObserver: MutationObserver | null = null;

function subscribeRadiusRefresh(listener: () => void): () => void {
	radiusRefreshListeners.add(listener);
	if (
		!cornerObserver &&
		typeof MutationObserver !== "undefined" &&
		typeof document !== "undefined"
	) {
		cornerObserver = new MutationObserver(() => {
			for (const refresh of radiusRefreshListeners) refresh();
		});
		cornerObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["data-ktab-corner"],
		});
	}
	return () => {
		radiusRefreshListeners.delete(listener);
		if (radiusRefreshListeners.size === 0 && cornerObserver) {
			cornerObserver.disconnect();
			cornerObserver = null;
		}
	};
}

/**
 * Register one element as a live moerat glass surface while `enabled` and a
 * scene exists. While registered the element carries
 * `data-ktab-glass-live="true"`, which switches off ALL legacy glass paint
 * on the root (globals.css: fill, gradients, border, shadow, backdrop blur)
 * so the lib canvas is the only material. Unmount, disable, scene loss or a
 * failed engine all remove the registration and the attribute, restoring the
 * CSS fallback material.
 *
 * `depsKey` is the caller-owned identity of the surface options (role,
 * material, floating, corner tier, tint): when it changes, the live surface
 * is updated in place via `handle.update` — including `radius: undefined`,
 * which forces the lib to re-read the element's current border-radius (the
 * `--shape-*` token can change with the Corner rounding preference without a
 * resize). The surface is never unregistered for an option change.
 */
export function useKtabGlassRegistration(
	element: HTMLElement | null,
	enabled: boolean,
	options: KtabGlassSurfaceOptions,
	depsKey: string,
): boolean {
	const scene = useKtabGlassScene();
	const optionsRef = useRef(options);
	optionsRef.current = options;
	const [live, setLive] = useState(false);
	const handleRef = useRef<ReturnType<GlassScene["addSurface"]> | null>(null);

	useEffect(() => {
		if (!enabled || !scene || !element || scene.error) {
			setLive(false);
			return;
		}
		let handle: ReturnType<GlassScene["addSurface"]>;
		try {
			handle = scene.addSurface(element, optionsRef.current);
		} catch {
			setLive(false);
			return;
		}
		handleRef.current = handle;
		element.dataset.ktabGlassLive = "true";
		setLive(true);
		return () => {
			handle.remove();
			handleRef.current = null;
			delete element.dataset.ktabGlassLive;
		};
	}, [enabled, scene, element]);

	// Live option changes (tint, material, corner tier) update the SAME
	// worker surface in place — no unregister, no recapture storm. `depsKey`
	// is the caller's identity of the options; the registration effect above
	// deliberately excludes it. Passing `radius: undefined` explicitly makes
	// the lib drop its cached radii and re-read the element's --shape-* token.
	const registeredKeyRef = useRef<string | null>(null);
	useEffect(() => {
		if (registeredKeyRef.current === null) {
			registeredKeyRef.current = depsKey;
			return;
		}
		if (registeredKeyRef.current === depsKey) return;
		registeredKeyRef.current = depsKey;
		const next = optionsRef.current;
		handleRef.current?.update({ ...next, radius: next.radius });
	}, [depsKey]);

	// Live Corner-rounding tracking for every registered surface (see
	// subscribeRadiusRefresh): the element's --shape-* token changed, so the
	// lib must drop its cached radii and re-read the computed border-radius.
	useEffect(() => {
		if (!live) return;
		return subscribeRadiusRefresh(() => {
			const next = optionsRef.current;
			handleRef.current?.update({ ...next, radius: next.radius });
		});
	}, [live]);

	return live;
}

/**
 * Convenience for the ui primitives that own a portal root element (menus,
 * popovers, tooltips, selects, sheets): when the caller's className carries
 * the `KTAB_GLASS_SURFACE_CLASS` marker (the liquid branches of
 * `glassMaterial` / `glassMenu` / `glassTooltip` add it), the returned
 * callback ref registers the root as a live surface. No marker (Flat mode)
 * means no registration and the primitive renders exactly as before.
 */
export function useKtabMarkedGlassSurface(
	className: unknown,
	options: KtabGlassSurfaceOptions,
	depsKey: string,
): (node: HTMLElement | null) => void {
	const [element, setElement] = useState<HTMLElement | null>(null);
	useKtabGlassRegistration(
		element,
		typeof className === "string" &&
			className.includes(KTAB_GLASS_SURFACE_CLASS),
		options,
		depsKey,
	);
	return useCallback((node: HTMLElement | null) => {
		setElement(node);
	}, []);
}
