"use client";

import { cn } from "@ktab/ui/lib/utils";
import { motion } from "motion/react";
import { useState } from "react";
import { SectionHeading } from "./section-heading";
import { DEMO_WALLPAPERS } from "./showcase-data";
import { SiteIcon } from "./stage/kit";

/* =========================================================
   Personalize — every choice applies to the whole dashboard.
   =========================================================
   The controls drive a live preview built from the product's own
   tokens: the corner scale, the glass recipes, the accent palette.
   Nothing here fakes an option the extension does not have. */

const GLASS_RECIPES = [
	{
		id: "clear",
		label: "Clear",
		field: "rgb(255 255 255 / 0.10)",
		blur: 6,
		ring: "rgb(255 255 255 / 0.16)",
	},
	{
		id: "balanced",
		label: "Balanced",
		field: "rgb(255 255 255 / 0.20)",
		blur: 14,
		ring: "rgb(255 255 255 / 0.22)",
	},
	{
		id: "tinted",
		label: "Tinted",
		field: "rgb(255 255 255 / 0.34)",
		blur: 22,
		ring: "rgb(255 255 255 / 0.3)",
	},
] as const;

const CORNER_TIERS = [
	{ id: "discreet", label: "Discreet", panel: 14, card: 10, control: 8 },
	{ id: "soft", label: "Soft", panel: 22, card: 15, control: 12 },
	{ id: "rounded", label: "Rounded", panel: 30, card: 21, control: 16 },
] as const;

const ACCENTS = [
	{ id: "blue", label: "Blue", light: "#007aff" },
	{ id: "yellow", label: "Yellow", light: "#d99b00" },
	{ id: "green", label: "Green", light: "#249a4a" },
	{ id: "purple", label: "Purple", light: "#9b3dc4" },
	{ id: "pink", label: "Pink", light: "#e52c58" },
] as const;

const PREVIEW_SITES = [
	{ id: "figma", title: "Figma", domain: "figma.com" },
	{ id: "linear", title: "Linear", domain: "linear.app" },
	{ id: "spotify", title: "Spotify", domain: "spotify.com" },
	{ id: "notion", title: "Notion", domain: "notion.so" },
];

export function Personalize() {
	const [wallpaper, setWallpaper] = useState<(typeof DEMO_WALLPAPERS)[number]>(
		DEMO_WALLPAPERS[0],
	);
	const [glass, setGlass] = useState<(typeof GLASS_RECIPES)[number]>(
		GLASS_RECIPES[1],
	);
	const [corners, setCorners] = useState<(typeof CORNER_TIERS)[number]>(
		CORNER_TIERS[1],
	);
	const [accent, setAccent] = useState<(typeof ACCENTS)[number]>(ACCENTS[0]);
	const [dark, setDark] = useState(false);

	return (
		<section
			id="customize"
			className="relative scroll-mt-24 py-(--landing-section-gap)"
			aria-labelledby="customize-title"
		>
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<SectionHeading
					eyebrow="Personalize"
					title="Set it once, notice it every day."
					description="Wallpapers, glass intensity, corner rounding, accent, light or dark. Every choice applies to the whole dashboard at once."
					id="customize-title"
				/>

				<div className="mt-12 grid items-start gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
					{/* Controls */}
					<div className="flex flex-col gap-6">
						<ControlRow label="Wallpaper">
							<div className="flex flex-wrap gap-2">
								{DEMO_WALLPAPERS.map((item) => (
									<button
										key={item.id}
										type="button"
										onClick={() => setWallpaper(item)}
										aria-pressed={wallpaper.id === item.id}
										className={cn(
											"ktab-squircle relative h-10 w-16 overflow-hidden rounded-[9px] ring-1 transition-[box-shadow,ring-color,transform] duration-150 ease-out active:scale-[0.96]",
											wallpaper.id === item.id
												? "ring-2"
												: "ring-black/[0.12] hover:ring-black/[0.24] dark:ring-white/[0.16] dark:hover:ring-white/[0.32]",
										)}
										style={
											wallpaper.id === item.id
												? ({
														"--tw-ring-color": accent.light,
														boxShadow: `0 0 0 3px ${accent.light}33`,
													} as React.CSSProperties)
												: undefined
										}
										title={item.label}
									>
										{/* biome-ignore lint/performance/noImgElement: real wallpaper thumbnails */}
										<img
											src={item.src}
											alt=""
											className="h-full w-full object-cover"
											loading="lazy"
											draggable={false}
										/>
									</button>
								))}
							</div>
						</ControlRow>

						<ControlRow label="Glass">
							<Segmented
								options={GLASS_RECIPES}
								value={glass.id}
								onChange={(id) =>
									setGlass(
										GLASS_RECIPES.find((item) => item.id === id) ??
											GLASS_RECIPES[1],
									)
								}
							/>
						</ControlRow>

						<ControlRow label="Corner rounding">
							<Segmented
								options={CORNER_TIERS}
								value={corners.id}
								onChange={(id) =>
									setCorners(
										CORNER_TIERS.find((item) => item.id === id) ??
											CORNER_TIERS[1],
									)
								}
							/>
						</ControlRow>

						<ControlRow label="Accent">
							<div className="flex items-center gap-2.5">
								{ACCENTS.map((item) => (
									<button
										key={item.id}
										type="button"
										onClick={() => setAccent(item)}
										aria-pressed={accent.id === item.id}
										aria-label={`${item.label} accent`}
										className={cn(
											"size-6 rounded-full ring-offset-2 transition-transform duration-150 ease-out active:scale-[0.9]",
											accent.id === item.id
												? "scale-110 ring-2 ring-foreground/60"
												: "ring-0 hover:scale-105",
										)}
										style={{
											background: item.light,
											...(accent.id === item.id
												? ({
														"--tw-ring-offset-color": "var(--background)",
													} as React.CSSProperties)
												: {}),
										}}
									/>
								))}
							</div>
						</ControlRow>

						<ControlRow label="Theme">
							<Segmented
								options={[
									{ id: "light", label: "Light" },
									{ id: "dark", label: "Dark" },
								]}
								value={dark ? "dark" : "light"}
								onChange={(id) => setDark(id === "dark")}
							/>
						</ControlRow>
					</div>

					{/* Live preview */}
					<div
						className="ktab-squircle relative aspect-[7/5] overflow-hidden transition-[border-radius] duration-300"
						style={
							{
								"--squircle-r": `${Math.round(corners.panel * 0.6)}px`,
								borderRadius: corners.panel,
								boxShadow: "var(--elevation-panel)",
							} as React.CSSProperties
						}
					>
						{/* biome-ignore lint/performance/noImgElement: real screenshot in a stage composition */}
						<img
							key={wallpaper.id}
							src={wallpaper.src}
							alt=""
							className="absolute inset-0 h-full w-full object-cover"
							loading="lazy"
							draggable={false}
						/>
						<div
							className={cn(
								"absolute inset-0 transition-colors duration-300",
								dark
									? "bg-[radial-gradient(120%_100%_at_50%_0%,rgb(0_0_0/0.4),rgb(0_0_0/0.24))]"
									: "bg-[radial-gradient(120%_100%_at_50%_0%,rgb(255_255_255/0.06),rgb(0_0_0/0.12))]",
							)}
						/>

						<div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8">
							{/* Clock */}
							<div className="flex flex-col items-center">
								<span className="ink-on-photo font-semibold text-[34px] tabular-nums leading-none tracking-[-0.05em]">
									9:41
								</span>
								<span className="ink-on-photo-muted mt-1 font-medium text-[12px]">
									Saturday, November 28
								</span>
							</div>

							{/* Search, with the glass recipe applied. */}
							<div
								className="flex h-11 w-full max-w-[320px] items-center gap-2.5 transition-[background-color,box-shadow,backdrop-filter] duration-300"
								style={{
									borderRadius: corners.control + 4,
									background: dark ? "rgb(12 12 14 / 0.44)" : glass.field,
									backdropFilter: `blur(${glass.blur}px)`,
									boxShadow: `inset 0 0 0 1px ${glass.ring}`,
								}}
							>
								{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
								<svg
									aria-hidden
									viewBox="0 0 20 20"
									className="ml-3.5 size-4 shrink-0 text-white/80"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.75"
									strokeLinecap="round"
								>
									<circle cx="9" cy="9" r="6" />
									<path d="m13.5 13.5 3.5 3.5" />
								</svg>
								<span className="text-[13.5px] text-white/60">
									Search your dashboard
								</span>
							</div>

							{/* Cards, with the corner tier applied. */}
							<div className="flex gap-3">
								{PREVIEW_SITES.map((site, index) => (
									<div
										key={site.id}
										className="flex flex-col items-center gap-1.5"
									>
										<div
											className="ktab-squircle relative flex h-[74px] w-[74px] items-center justify-center transition-[border-radius] duration-300"
											style={
												{
													"--squircle-r": `${Math.round(corners.card * 0.6)}px`,
													borderRadius: corners.card,
												} as React.CSSProperties
											}
										>
											<div
												className="ktab-squircle demo-face absolute inset-0 transition-[border-radius] duration-300"
												style={
													{
														borderRadius: corners.card,
														"--demo-hue": (index * 73 + 216) % 360,
													} as React.CSSProperties
												}
											/>
											{index === 0 ? (
												<span
													aria-hidden
													className="ktab-squircle absolute -inset-1 transition-[border-radius,box-shadow] duration-300"
													style={{
														borderRadius: corners.card + 4,
														boxShadow: `0 0 0 2px ${accent.light}`,
													}}
												/>
											) : null}
											<SiteIcon
												domain={site.domain}
												size={26}
												className="relative"
											/>
										</div>
										<span className="max-w-[74px] truncate font-medium text-[10px] text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.5)]">
											{site.title}
										</span>
									</div>
								))}
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}

function ControlRow({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div className="flex flex-col gap-3">
			<span className="font-medium text-[13px] text-foreground/80">
				{label}
			</span>
			{children}
		</div>
	);
}

function Segmented<const T extends readonly { id: string; label: string }[]>({
	options,
	value,
	onChange,
}: {
	options: T;
	value: string;
	onChange: (id: string) => void;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: radiogroup of buttons is the shared pattern here
		<div
			role="radiogroup"
			className="face-segment inline-flex h-9 w-fit items-center gap-0.5 self-start rounded-full p-0.5 ring-1 ring-black/[0.06] dark:ring-white/[0.08]"
		>
			{options.map((option) => {
				const selected = option.id === value;
				return (
					// biome-ignore lint/a11y/useSemanticElements: role="radio" keeps the segmented control's keyboard semantics
					<button
						key={option.id}
						type="button"
						role="radio"
						aria-checked={selected}
						onClick={() => onChange(option.id)}
						className={cn(
							"relative h-full rounded-full px-3.5 font-medium text-[12.5px] transition-colors duration-150",
							selected
								? "text-foreground"
								: "text-foreground/55 hover:text-foreground",
						)}
					>
						{selected ? (
							<motion.span
								layoutId={`segment-${options.map((o) => o.id).join("-")}`}
								className="face-segment-selected absolute inset-0 rounded-full shadow-control"
								transition={{ type: "spring", stiffness: 520, damping: 38 }}
							/>
						) : null}
						<span className="relative">{option.label}</span>
					</button>
				);
			})}
		</div>
	);
}
