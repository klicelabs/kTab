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

/** The 0…100 Glass intensity slider mapped onto the lib's 0…1 tint amount. */
export function tintAmountForIntensity(intensity: number): number {
	if (!Number.isFinite(intensity)) return 0.6;
	return Math.min(1, Math.max(0, intensity / 100));
}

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
	/** Global Glass intensity 0…100 (drives the lib tint amount live). */
	glassIntensity?: number;
	children?: ReactNode;
}

/**
 * The single moerat scene for the newtab page.
 *
 * The scene is created with the vanilla `createGlassScene` API rooted at
 * `document.body`, so portal content (Base UI menus/popovers/tooltips,
 * dialogs) is captured together with the page behind the glass instead of
 * falling outside the scene. Adaptive tone flipping stays OFF: kTab owns
 * its ink contracts (`--ktab-glass-foreground-*`, per-theme veils), and the
 * lib's backdrop-adaptive relabeling would fight them; `adaptive: false`
 * keeps the scene appearance (product Light/Dark) authoritative.
 *
 * The live scene is also published as `window.__ktabGlassScene` for the one
 * non-React surface on the page — the tab-switcher overlay highlight, which
 * the page-world receiver mounts as plain DOM. Everywhere else (Flat mode,
 * popup, content-script worlds) the global is absent and surfaces keep
 * their CSS fallback.
 */
export function KtabGlassScene({
	enabled = true,
	resolvedDark = true,
	glassIntensity = 60,
	className,
	style,
	children,
	...props
}: KtabGlassSceneProps) {
	const [scene, setScene] = useState<GlassScene | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the scene is created once per enabled period with the then-current appearance/intensity; later changes configure the live scene (effect below) instead of recreating it.
	useEffect(() => {
		if (!enabled) return;
		if (typeof document === "undefined") return;
		const created = createGlassScene({
			root: document.body,
			appearance: resolvedDark ? "dark" : "light",
			material: "regular",
			adaptive: false,
			tintAmount: tintAmountForIntensity(glassIntensity),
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
		// Appearance/intensity changes configure the live scene below; the
		// scene itself is created once per enabled period.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [enabled]);

	useEffect(() => {
		scene?.configure({
			appearance: resolvedDark ? "dark" : "light",
			tintAmount: tintAmountForIntensity(glassIntensity),
		});
	}, [scene, resolvedDark, glassIntensity]);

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
