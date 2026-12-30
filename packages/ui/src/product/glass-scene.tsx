"use client";

import { createGlassScene, type GlassScene } from "@moerat/liquid-glass";
import {
	type CSSProperties,
	type HTMLAttributes,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import {
	KtabGlassSceneContext,
	type KtabGlassSceneHandle,
} from "./glass-registration";

export type { KtabGlassSceneHandle };

interface WindowWithGlassScene extends Window {
	__ktabGlassScene?: GlassScene;
}

export interface KtabGlassSceneProps extends HTMLAttributes<HTMLDivElement> {
	/**
	 * Glass mode on/off. The wrapper element identity is stable across
	 * toggles (only the vanilla scene attaches/detaches), so switching
	 * Glass ↔ Flat never remounts the page subtree.
	 */
	enabled?: boolean;
	/** Theme appearance for the glass: the product's resolved Light/Dark. */
	resolvedDark?: boolean;
	children?: ReactNode;
}

/**
 * The single moerat scene for the newtab page.
 *
 * Variant mapping (lib props — there is no Glass intensity setting):
 *   appearance        ← product resolved Light/Dark (scene.configure live)
 *   material          ← per surface (seam/adapters: clear for hero/toolbar
 *                       pills, regular for panels, widgets, tiles, settings)
 *   tintAmount        ← lib default ("default" = 0.5 frost); clear surfaces
 *                       carry their own role tint overlay instead, because
 *                       tintAmount is regular-only in the lib contract
 *   floating          ← panels (menus, popovers, tooltips, search results)
 *   adaptive: false   ← product ink contract (§--ktab-glass-foreground-*)
 *   radius            ← each surface's own --shape-* token (border-radius of
 *                       the live element, re-read on Corner rounding change)
 *
 * The scene is created with the vanilla `createGlassScene` API rooted at
 * `document.body`, so portal content (menus, popovers, tooltips, dialogs)
 * is captured together with the page behind it.
 *
 * The live scene is also published as `window.__ktabGlassScene` for the one
 * non-React surface on the page — the tab-switcher overlay highlight.
 * Everywhere else (Flat mode, popup, content-script worlds) the global is
 * absent and surfaces keep their CSS fallback.
 */
export function KtabGlassScene({
	enabled = true,
	resolvedDark = true,
	className,
	style,
	children,
	...props
}: KtabGlassSceneProps) {
	const [scene, setScene] = useState<GlassScene | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the scene is created once per enabled period with the then-current appearance; later appearance changes configure the live scene (effect below) instead of recreating it.
	useEffect(() => {
		if (!enabled) return;
		if (typeof document === "undefined") return;
		const created = createGlassScene({
			root: document.body,
			appearance: resolvedDark ? "dark" : "light",
			material: "regular",
			adaptive: false,
		});
		setScene(created);
		(window as WindowWithGlassScene).__ktabGlassScene = created;
		return () => {
			created.destroy();
			setScene(null);
			const win = window as WindowWithGlassScene;
			if (win.__ktabGlassScene === created) {
				delete win.__ktabGlassScene;
			}
		};
		// Appearance changes configure the live scene below; the scene itself
		// is created once per enabled period.
	}, [enabled]);

	useEffect(() => {
		scene?.configure({
			appearance: resolvedDark ? "dark" : "light",
		});
	}, [scene, resolvedDark]);

	return (
		<KtabGlassSceneContext.Provider value={scene}>
			<div
				data-ktab-glass-scene={enabled ? "true" : undefined}
				className={className}
				style={style as CSSProperties}
				{...props}
			>
				{children}
			</div>
		</KtabGlassSceneContext.Provider>
	);
}
