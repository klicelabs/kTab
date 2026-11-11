"use client";

import { LiquidGlass } from "@ktab/ui/components/liquid-glass";
import { liquidTileStyles } from "@ktab/ui/lib/glass-variants";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { Check } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import { type CSSProperties, useState } from "react";

import { DEMO_WALLPAPERS, siteIconUrl } from "./showcase-data";

const INTENSITY_OPTIONS = [
	{ id: "clear", label: "Clear", value: 0.2 },
	{ id: "balanced", label: "Balanced", value: 0.6 },
	{ id: "tinted", label: "Tinted", value: 0.95 },
] as const;

type IntensityId = (typeof INTENSITY_OPTIONS)[number]["id"];

const CORNER_OPTIONS = [
	{ id: "discreet", label: "Discreet" },
	{ id: "soft", label: "Soft" },
	{ id: "rounded", label: "Rounded" },
] as const;

type CornerId = (typeof CORNER_OPTIONS)[number]["id"];

/**
 * The three corner tiers are the extension's own tokens
 * (apps/extension/src/styles/tokens.css), scoped to the preview so the
 * control demonstrates the real scale rather than an approximation.
 */
const CORNER_TIERS: Record<CornerId, CSSProperties> = {
	discreet: {
		"--shape-panel": "14px",
		"--shape-panel-fallback": "9px",
		"--shape-section": "12px",
		"--shape-section-fallback": "7px",
		"--shape-surface": "10px",
		"--shape-surface-fallback": "6px",
		"--shape-card": "10px",
		"--shape-card-fallback": "5px",
		"--shape-control": "8px",
		"--shape-control-fallback": "5px",
		"--shape-pill": "8px",
		"--shape-pill-fallback": "5px",
		"--shape-thumb": "8px",
		"--shape-thumb-fallback": "5px",
	} as CSSProperties,
	soft: {
		"--shape-panel": "28px",
		"--shape-panel-fallback": "17px",
		"--shape-section": "22px",
		"--shape-section-fallback": "13px",
		"--shape-surface": "18px",
		"--shape-surface-fallback": "11px",
		"--shape-card": "18px",
		"--shape-card-fallback": "10px",
		"--shape-control": "16px",
		"--shape-control-fallback": "10px",
		"--shape-pill": "14px",
		"--shape-pill-fallback": "9px",
		"--shape-thumb": "12px",
		"--shape-thumb-fallback": "7px",
	} as CSSProperties,
	rounded: {
		"--shape-panel": "36px",
		"--shape-panel-fallback": "22px",
		"--shape-section": "28px",
		"--shape-section-fallback": "17px",
		"--shape-surface": "24px",
		"--shape-surface-fallback": "14px",
		"--shape-card": "24px",
		"--shape-card-fallback": "13px",
		"--shape-control": "20px",
		"--shape-control-fallback": "12px",
		"--shape-pill": "16px",
		"--shape-pill-fallback": "10px",
		"--shape-thumb": "16px",
		"--shape-thumb-fallback": "10px",
	} as CSSProperties,
};

const PREVIEW_CARDS = [
	{ title: "Figma", domain: "figma.com" },
	{ title: "GitHub", domain: "github.com" },
	{ title: "Notion", domain: "notion.so" },
	{ title: "Spotify", domain: "spotify.com" },
] as const;

/**
 * Appearance, demonstrated with the product's real parameters: a bundled
 * wallpaper, the global glass intensity, and the corner scale.
 */
export function AppearanceDemo() {
	const [wallpaper, setWallpaper] = useState(0);
	const [intensity, setIntensity] = useState<IntensityId>("balanced");
	const [corner, setCorner] = useState<CornerId>("soft");

	const intensityValue =
		INTENSITY_OPTIONS.find((option) => option.id === intensity)?.value ?? 0.6;

	return (
		<div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
			{/* Controls */}
			<div className="flex flex-col gap-7">
				<fieldset className="flex flex-col gap-3">
					<legend className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.16em]">
						Wallpaper
					</legend>
					<div className="grid grid-cols-4 gap-2">
						{DEMO_WALLPAPERS.map((option, index) => {
							const selected = index === wallpaper;
							return (
								<button
									key={option.id}
									type="button"
									aria-pressed={selected}
									aria-label={option.label}
									title={option.label}
									onClick={() => setWallpaper(index)}
									className={cn(
										"group relative aspect-[3/4] overflow-hidden",
										ktabShape("thumbnail"),
										"ring-1 ring-black/10 transition-[transform,box-shadow] duration-150 ease-out dark:ring-white/15",
										selected
											? "ring-2 ring-foreground/70"
											: "hover:ring-foreground/25 active:scale-[0.96]",
									)}
								>
									<Image
										src={option.src}
										alt=""
										fill
										sizes="(max-width: 1024px) 100vw, 60vw"
										className="object-cover"
									/>
									{selected ? (
										<span className="absolute right-1 bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
											<Check aria-hidden className="size-2.5" strokeWidth={3} />
										</span>
									) : null}
								</button>
							);
						})}
					</div>
				</fieldset>

				<fieldset className="flex flex-col gap-3">
					<legend className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.16em]">
						Glass intensity
					</legend>
					<Segmented
						options={INTENSITY_OPTIONS.map(({ id, label }) => ({ id, label }))}
						value={intensity}
						onChange={(id) => setIntensity(id as IntensityId)}
						indicator="intensity"
					/>
				</fieldset>

				<fieldset className="flex flex-col gap-3">
					<legend className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.16em]">
						Corners
					</legend>
					<Segmented
						options={CORNER_OPTIONS.map(({ id, label }) => ({ id, label }))}
						value={corner}
						onChange={(id) => setCorner(id as CornerId)}
						indicator="corner"
					/>
				</fieldset>

				<p className="text-pretty text-[12.5px] text-muted-foreground leading-[1.6]">
					These are the same three settings the extension ships in Appearance —
					applied live, with the product&apos;s own squircle geometry.
				</p>
			</div>

			{/* Live preview */}
			<div
				style={
					{
						...CORNER_TIERS[corner],
						"--ktab-glass-intensity": intensityValue,
					} as CSSProperties
				}
				className={cn(
					"relative overflow-hidden",
					ktabShape("panel"),
					"shadow-panel ring-1 ring-black/10 dark:ring-white/10",
				)}
			>
				{DEMO_WALLPAPERS.map((option, index) => (
					/* eslint-disable-next-line @next/next/no-img-element */
					<Image
						key={option.id}
						src={option.src}
						alt=""
						fill
						sizes="(max-width: 1024px) 100vw, 55vw"
						aria-hidden={index !== wallpaper}
						className={cn(
							"object-cover",
							"transition-opacity duration-500 ease-out motion-reduce:transition-none",
							index === wallpaper ? "opacity-100" : "opacity-0",
						)}
					/>
				))}
				<div aria-hidden className="absolute inset-0 bg-black/25" />

				<div className="relative flex min-h-[21rem] flex-col gap-5 p-4 sm:p-6">
					<div className="flex justify-center">
						<LiquidGlass blur={8} saturation={1.35} shape="toolbar">
							<div className="flex items-center gap-0.5 p-1">
								{["All", "Design", "Dev"].map((label, index) => (
									<span
										key={label}
										className={cn(
											"inline-flex h-7 items-center rounded-full px-3 font-medium text-[12px]",
											index === 0
												? "bg-black/[0.28] text-[var(--ktab-glass-foreground-primary)] dark:bg-white/[0.14]"
												: "text-[var(--ktab-glass-foreground-muted)]",
										)}
									>
										{label}
									</span>
								))}
							</div>
						</LiquidGlass>
					</div>

					<div className="flex flex-col items-center gap-0.5 text-center">
						<span className="font-semibold text-[10.5px] text-white/60 uppercase tracking-[0.14em]">
							Wednesday, November 11
						</span>
						<span className="font-semibold text-[clamp(2rem,4vw,2.6rem)] text-white tabular-nums leading-none tracking-[-0.05em]">
							09:41
						</span>
					</div>

					<div className="mt-auto grid grid-cols-4 gap-2">
						{PREVIEW_CARDS.map((card) => (
							<div
								key={card.domain}
								className={cn(
									"flex aspect-[4/5] flex-col items-center justify-center gap-1.5 p-1",
									ktabShape("card"),
									liquidTileStyles,
								)}
							>
								<Image
									src={siteIconUrl(card.domain)}
									alt=""
									unoptimized
									width={28}
									height={28}
									className="size-7 rounded-[7px] shadow-[0_4px_10px_-4px_rgb(0_0_0/0.6)]"
								/>
								<span className="max-w-full truncate font-medium text-[10px] text-white/85">
									{card.title}
								</span>
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}

function Segmented({
	options,
	value,
	onChange,
	indicator,
}: {
	options: readonly { id: string; label: string }[];
	value: string;
	onChange: (id: string) => void;
	indicator: string;
}) {
	return (
		<div className="flex w-fit items-center gap-0.5 rounded-full bg-foreground/[0.05] p-0.5 ring-1 ring-foreground/[0.06]">
			{options.map((option) => {
				const active = value === option.id;
				return (
					<button
						key={option.id}
						type="button"
						aria-pressed={active}
						onClick={() => onChange(option.id)}
						className={cn(
							"relative inline-flex h-8 items-center rounded-full px-3.5 font-medium text-[12.5px]",
							"transition-[color] duration-150 ease-out active:scale-[0.96]",
							active
								? "text-foreground"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						{active ? (
							<motion.span
								layoutId={`appearance-${indicator}`}
								className="absolute inset-0 rounded-full bg-background shadow-control"
								transition={{
									type: "spring",
									stiffness: 520,
									damping: 38,
									mass: 0.6,
								}}
							/>
						) : null}
						<span className="relative">{option.label}</span>
					</button>
				);
			})}
		</div>
	);
}
