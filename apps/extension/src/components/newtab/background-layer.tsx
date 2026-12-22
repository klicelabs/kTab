import { glassForeground, HERO_TEXT_SHADOW } from "@ktab/ui/product/glass";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	cleanSurfaceCss,
	DEFAULT_BACKGROUND,
	GRADIENTS,
} from "../../lib/constants";
import { cn, cssUrl } from "../../lib/utils";
import {
	decodeWallpaper,
	pexelsCreditUrl,
} from "../../lib/wallpaper-presentation";
import type { Settings } from "../../types";
import "./wallpaper-transition.css";
import {
	prepareNextWallpaper,
	refreshWallpaper,
} from "../../services/wallpaper";
import { useImageStore } from "../../stores/image-store";
import { useSetupStore } from "../../stores/setup-store";
import { useAppearance } from "./appearance-provider";
import { GlassSurface } from "./toolbar/glass-surface";

function getInitialBackgroundCss(dark: boolean): string {
	try {
		const bg = useSetupStore.getState().settings.background;
		if (bg.type === "none") return cleanSurfaceCss(dark);
		if (bg.type === "gradient" && bg.gradientId) {
			const g = GRADIENTS.find((x) => x.id === bg.gradientId);
			if (g) return g.css;
		}
		if (bg.type === "pexels") {
			return DEFAULT_BACKGROUND.color;
		}
		if (bg.type === "solid" && bg.color) {
			return bg.color;
		}
	} catch {
		// Store not ready or in SSR/test
	}
	return DEFAULT_BACKGROUND.color;
}

function withImagePosition(background: string, position: string): string {
	return background.replace(
		/ center \/ cover no-repeat$/,
		` ${position} / cover no-repeat`,
	);
}

export function BackgroundLayer({
	contained = false,
}: {
	contained?: boolean;
}) {
	const { isLiquid, resolvedDark } = useAppearance();
	const type = useSetupStore((s) => s.settings.background.type);
	const imageId = useSetupStore((s) => s.settings.background.imageId);
	const gradientId = useSetupStore((s) => s.settings.background.gradientId);
	const color = useSetupStore((s) => s.settings.background.color);
	const pexelsImageId = useSetupStore(
		(s) => s.settings.background.pexelsImageId,
	);
	const pexelsPhoto = useSetupStore((s) => s.settings.background.pexelsPhoto);
	const pexelsPosition = useSetupStore(
		(s) => s.settings.background.pexelsPosition,
	);
	const pexelsQuery = useSetupStore((s) => s.settings.background.pexelsQuery);
	const pexelsFrequency = useSetupStore(
		(s) => s.settings.background.pexelsFrequency,
	);
	const creditTextClassName = cn(
		"min-w-0",
		isLiquid ? glassForeground("secondary") : "text-muted-foreground",
	);
	const creditLinkClassName = cn(
		"transition-colors focus-visible:outline-2 focus-visible:outline-current focus-visible:outline-offset-2",
		isLiquid
			? "hover:text-[var(--ktab-glass-foreground-primary)]"
			: "hover:text-foreground",
	);
	const previewBackgroundImage = useImageStore((s) => s.previewBackgroundImage);
	const previewBackgroundColor = useImageStore((s) => s.previewBackgroundColor);

	const blur = useSetupStore((s) => s.settings.background.blur);
	const brightness = useSetupStore((s) => s.settings.background.brightness);
	const opacity = useSetupStore((s) => s.settings.background.opacity);

	const getBackgroundImage = useImageStore((s) => s.getBackgroundImage);
	const cleanSurface = cleanSurfaceCss(resolvedDark);
	const [bgCss, setBgCss] = useState<string>(() =>
		getInitialBackgroundCss(resolvedDark),
	);
	const currentCssRef = useRef(bgCss);
	const hasPaintedImage = useRef(type !== "pexels");
	const [outgoingCss, setOutgoingCss] = useState<string | null>(null);
	const [displayedPhoto, setDisplayedPhoto] =
		useState<Settings["background"]["pexelsPhoto"]>(null);
	const commitBackground = useCallback((css: string) => {
		if (currentCssRef.current === css) return;
		setOutgoingCss(hasPaintedImage.current ? currentCssRef.current : null);
		hasPaintedImage.current = true;
		currentCssRef.current = css;
		setBgCss(css);
	}, []);
	useEffect(() => {
		if (!outgoingCss) return;
		const timeout = setTimeout(() => setOutgoingCss(null), 400);
		return () => clearTimeout(timeout);
	}, [outgoingCss]);
	useEffect(() => {
		if (
			type !== "pexels" ||
			pexelsFrequency === "per-tab" ||
			pexelsFrequency === "locked"
		)
			return;
		const interval = setInterval(() => {
			refreshWallpaper().catch(() => undefined);
		}, 60_000);
		return () => clearInterval(interval);
	}, [type, pexelsFrequency]);

	const lastFetchedKeyRef = useRef<string>("");
	const pendingRefreshRef = useRef<Promise<void> | null>(null);
	const generationRef = useRef(0);

	const resolveImage = useCallback(
		async (imgId: string): Promise<string | null> => {
			try {
				const dataUrl = await getBackgroundImage(imgId);
				if (dataUrl) {
					// Awaiting a full decode kept the neutral frame up for the
					// whole decode (hundreds of ms on a phone) — the visible
					// "flash" on every new tab. Race it: a fast decode still
					// proves the bytes are good; a slow one commits anyway
					// after 80ms and keeps decoding in the background, so the
					// photo paints as soon as the renderer has it. A decode
					// that FAILS fast still refuses the commit.
					const verdict = await Promise.race([
						decodeWallpaper(dataUrl).then((ok) => (ok ? "ok" : "bad")),
						new Promise<"slow">((resolve) =>
							window.setTimeout(() => resolve("slow"), 80),
						),
					]);
					if (verdict === "bad") return null;
					return `${cssUrl(dataUrl)} center / cover no-repeat`;
				}
			} catch {
				// fall through
			}
			return null;
		},
		[getBackgroundImage],
	);

	const applyImage = useCallback(
		async (imgId: string, isCurrent: () => boolean) => {
			const css = await resolveImage(imgId);
			if (!isCurrent() || !css) return;
			commitBackground(css);
			setDisplayedPhoto(null);
		},
		[resolveImage, commitBackground],
	);

	const resolvePreview = useCallback(
		async (dataUrl: string): Promise<string | null> => {
			try {
				if (!(await decodeWallpaper(dataUrl))) return null;
				return `${cssUrl(dataUrl)} center / cover no-repeat`;
			} catch {
				return null;
			}
		},
		[],
	);

	useEffect(() => {
		const generation = ++generationRef.current;
		let cancelled = false;
		const isCurrent = () => !cancelled && generationRef.current === generation;
		const fallback = color || DEFAULT_BACKGROUND.color;

		(async () => {
			if (previewBackgroundImage) {
				lastFetchedKeyRef.current = "";
				const css = await resolvePreview(previewBackgroundImage);
				if (!isCurrent() || !css) return;
				commitBackground(css);
				setDisplayedPhoto(null);
				return;
			}

			if (type === "pexels") {
				const fetchKey = `${pexelsQuery}|${pexelsFrequency}`;
				// Per-tab means a genuinely new photo each open, so the previous
				// one is never shown. Every other frequency keeps the cached photo
				// on screen immediately; rotation continues behind it instead of
				// blocking the first frame on a network round-trip.
				const paintCached = pexelsFrequency !== "per-tab" && !!pexelsImageId;
				if (paintCached) {
					const cachedCss = await resolveImage(pexelsImageId);
					if (!isCurrent()) return;
					if (cachedCss) {
						commitBackground(cachedCss);
						setDisplayedPhoto(pexelsPhoto ?? null);
					}
				}

				if (lastFetchedKeyRef.current !== fetchKey) {
					lastFetchedKeyRef.current = fetchKey;
					pendingRefreshRef.current = refreshWallpaper();
				}
				// StrictMode and store updates must await the same startup rotation.
				const rotation = pendingRefreshRef.current;
				if (paintCached) {
					// Never let the successor cache slow down the cached frame.
					void rotation
						?.then(() => prepareNextWallpaper())
						.catch(() => undefined);
				}
				await rotation;
				if (!isCurrent()) return;

				const fresh = useSetupStore.getState().settings.background;
				const nextImageId = fresh.pexelsImageId ?? pexelsImageId;
				if (nextImageId) {
					const css = await resolveImage(nextImageId);
					if (isCurrent() && css) {
						commitBackground(css);
						setDisplayedPhoto(
							(nextImageId === pexelsImageId
								? pexelsPhoto
								: fresh.pexelsPhoto) ?? null,
						);
						if (!paintCached)
							void prepareNextWallpaper().catch(() => undefined);
					} else if (isCurrent()) {
						await refreshWallpaper(true);
					}
				}
				return;
			}

			if (type === "image" && imageId) {
				lastFetchedKeyRef.current = "";
				await applyImage(imageId, isCurrent);
				return;
			}

			if (type === "gradient" && gradientId) {
				lastFetchedKeyRef.current = "";
				const g = GRADIENTS.find((x) => x.id === gradientId) || GRADIENTS[0];
				if (isCurrent()) {
					commitBackground(g.css);
					setDisplayedPhoto(null);
				}
				return;
			}

			if (type === "none") {
				lastFetchedKeyRef.current = "";
				if (isCurrent()) {
					commitBackground(cleanSurface);
					setDisplayedPhoto(null);
				}
				return;
			}

			lastFetchedKeyRef.current = "";
			if (isCurrent()) {
				commitBackground(fallback);
				setDisplayedPhoto(null);
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [
		type,
		pexelsImageId,
		pexelsPhoto,
		commitBackground,
		pexelsQuery,
		pexelsFrequency,
		imageId,
		gradientId,
		color,
		cleanSurface,
		previewBackgroundImage,
		applyImage,
		resolveImage,
		resolvePreview,
	]);

	const position = type === "pexels" ? (pexelsPosition ?? "center") : "center";
	const photoUrl =
		pexelsCreditUrl(displayedPhoto?.url) ?? "https://www.pexels.com/";
	const photographerUrl = pexelsCreditUrl(displayedPhoto?.photographerUrl);

	return (
		<>
			<div
				id="bg-layer"
				className={cn(
					contained ? "absolute z-0" : "fixed -z-10",
					"pointer-events-none inset-0 overflow-hidden transition-[filter,opacity] duration-200 ease-out motion-reduce:transition-none",
				)}
				style={{
					// Staged images retain priority; solid commits paint synchronously,
					// without waiting for the background-resolution effect.
					background: withImagePosition(
						previewBackgroundImage
							? bgCss
							: type === "solid"
								? (previewBackgroundColor ??
									(color || DEFAULT_BACKGROUND.color))
								: type === "none"
									? cleanSurface
									: bgCss,
						position,
					),
					// An identity filter (blur 0 / brightness 100, the defaults)
					// still forces a full-screen filter layer on some engines —
					// the layer every scroll frame under the content belongs to.
					// Only pay for the filter when it changes pixels.
					filter:
						(blur ?? 0) > 0 || (brightness ?? 100) !== 100
							? `blur(${blur}px) brightness(${brightness}%)`
							: undefined,
					opacity: (opacity ?? 100) / 100,
				}}
			>
				{outgoingCss && type !== "solid" && !previewBackgroundColor ? (
					<div
						key={bgCss}
						aria-hidden="true"
						className="wallpaper-outgoing absolute inset-0 motion-reduce:hidden"
						style={{ background: withImagePosition(outgoingCss, position) }}
					/>
				) : null}
			</div>
			{displayedPhoto ? (
				<>
					{/* Desktop keeps the badge shape around the credit. */}
					<GlassSurface
						role="complementary"
						variant="toolbar"
						data-photo-credit="true"
						aria-label="Photo credits"
						className={cn(
							contained ? "absolute" : "fixed",
							"max-[760px]:hidden",
							"bottom-3 left-[var(--speed-dial-lateral-gutter)] z-10 max-w-[calc(100%-2*var(--speed-dial-lateral-gutter))] px-3 py-1.5 text-xs leading-relaxed",
						)}
					>
						<span
							className={cn(
								creditTextClassName,
								"flex min-w-0 items-center gap-1",
							)}
						>
							{/* Pexels attribution keeps both required paths without
							    nesting links: "Photo by" opens the photo page, the
							    name opens the photographer's profile. */}
							<a
								className={cn(creditLinkClassName, "shrink-0")}
								href={photoUrl}
								target="_blank"
								rel="noopener noreferrer"
							>
								Photo by
							</a>
							{photographerUrl ? (
								<a
									className={cn(creditLinkClassName, "min-w-0 truncate")}
									href={photographerUrl}
									target="_blank"
									rel="noopener noreferrer"
								>
									{displayedPhoto.photographer}
								</a>
							) : (
								<span className="min-w-0 truncate">
									{displayedPhoto.photographer}
								</span>
							)}
						</span>
					</GlassSurface>
					{/* Mobile: no badge — plain "Photo by <name>" text over the
					    wallpaper, kept legible by the shared hero text shadow. */}
					<aside
						aria-label="Photo credits"
						data-photo-credit="true"
						style={{ textShadow: HERO_TEXT_SHADOW }}
						className={cn(
							contained ? "absolute" : "fixed",
							"hidden max-[760px]:flex",
							"bottom-3 left-[var(--speed-dial-lateral-gutter)] z-10 max-w-[calc(100%-2*var(--speed-dial-lateral-gutter))] items-center gap-1 text-white text-xs leading-relaxed",
						)}
					>
						<a
							className={cn(creditLinkClassName, "shrink-0")}
							href={photoUrl}
							target="_blank"
							rel="noopener noreferrer"
						>
							Photo by
						</a>
						{photographerUrl ? (
							<a
								className={cn(creditLinkClassName, "min-w-0 truncate")}
								href={photographerUrl}
								target="_blank"
								rel="noopener noreferrer"
							>
								{displayedPhoto.photographer}
							</a>
						) : (
							<span className="min-w-0 truncate">
								{displayedPhoto.photographer}
							</span>
						)}
					</aside>
				</>
			) : null}
		</>
	);
}
