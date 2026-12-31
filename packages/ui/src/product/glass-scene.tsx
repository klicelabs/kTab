"use client";

import type { GlassScene } from "@moerat/liquid-glass";
import {
	GlassScene as LibGlassScene,
	preloadGlassEngine,
	useGlassScene,
} from "@moerat/liquid-glass/react";
import {
	type CSSProperties,
	type HTMLAttributes,
	type ReactNode,
	useEffect,
	useMemo,
} from "react";
import { KtabGlassSceneContext } from "./glass-registration";

export type { KtabGlassSceneHandle } from "./glass-registration";

interface WindowWithGlassScene extends Window {
	__ktabGlassScene?: GlassScene;
}

export interface KtabGlassSceneProps extends HTMLAttributes<HTMLDivElement> {
	/**
	 * Glass mode on/off. The lib GlassScene provider stays mounted so the page
	 * subtree never remounts across a Glass <-> Flat toggle; in Flat the scene
	 * is rooted at a detached inert element and the bridge exposes NO scene to
	 * kTab surfaces (zero registrations, zero canvases, calm CSS only).
	 */
	enabled?: boolean;
	/** Theme appearance for the glass: the product's resolved Light/Dark. */
	resolvedDark?: boolean;
	children?: ReactNode;
}

/**
 * Bridge between the lib's React scene provider (which all lib components —
 * GlassToolbar, GlassSegmented, GlassSwitch — read via useGlassScene) and
 * kTab's own product surfaces, which register directly through
 * KtabGlassSceneContext (`useKtabGlassRegistration` → scene.addSurface).
 *
 * The lib scene is the ONE scene for the page: captureRoot is document.body
 * in Glass mode so portals (search overlay, context menus, dialogs, settings)
 * are captured with the page. `adaptive: false` keeps the product ink
 * contract (--ktab-glass-foreground-*); every surface resolves its own
 * --shape-* radius and re-reads it on Corner rounding changes.
 */
export function KtabGlassScene({
	enabled = true,
	resolvedDark = true,
	className,
	style,
	children,
	...props
}: KtabGlassSceneProps) {
	// Detached root for Flat: the lib provider must stay mounted (remounting it
	// would reset Settings panes/scroll), but its scene must observe nothing on
	// the live page while Flat owns the surface.
	const inertRoot = useMemo(
		() =>
			typeof document !== "undefined"
				? document.createElement("div")
				: undefined,
		[],
	);

	useEffect(() => {
		if (enabled) preloadGlassEngine();
	}, [enabled]);

	return (
		<LibGlassScene
			captureRoot={
				enabled
					? typeof document !== "undefined"
						? document.body
						: undefined
					: inertRoot
			}
			appearance={resolvedDark ? "dark" : "light"}
			material="regular"
			adaptive={false}
			data-ktab-glass-scene={enabled ? "true" : "flat"}
			className={className}
			style={style as CSSProperties}
			{...props}
		>
			<KtabSceneBridge enabled={enabled}>{children}</KtabSceneBridge>
		</LibGlassScene>
	);
}

function KtabSceneBridge({
	enabled,
	children,
}: {
	enabled: boolean;
	children: ReactNode;
}) {
	const scene = useGlassScene();
	const live = enabled && scene && !scene.error ? scene : null;

	useEffect(() => {
		if (!live) return;
		const win = window as WindowWithGlassScene;
		win.__ktabGlassScene = live;
		return () => {
			if (win.__ktabGlassScene === live) delete win.__ktabGlassScene;
		};
	}, [live]);

	return (
		<KtabGlassSceneContext.Provider value={live}>
			{children}
		</KtabGlassSceneContext.Provider>
	);
}
