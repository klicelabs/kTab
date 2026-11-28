"use client";

import { cn } from "@ktab/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { demoHue, siteIconUrl } from "../showcase-data";

/* =========================================================
   The miniature dashboard vocabulary.
   =========================================================
   Every stage draws the product with the product's own geometry:
   medium tiles (160×176, 30px footer), the icon-mode cell (104×124,
   76px icon), the 56px search field, the 48px quick links rail —
   all at the shipped "soft" corner scale. Fills are the product's
   real fallback states (deterministic hue wash + favicon), never
   an invented screenshot. */

export interface StageSite {
	readonly id: string;
	readonly title: string;
	readonly domain: string;
}

export function SiteIcon({
	domain,
	size,
	className,
}: {
	domain: string;
	size: number;
	className?: string;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: product icon service, fixed sizes
		<img
			src={siteIconUrl(domain)}
			alt=""
			aria-hidden
			width={size}
			height={size}
			className={cn("select-none", className)}
			style={{
				width: size,
				height: size,
				borderRadius: `${Math.round(size * 0.24)}px`,
			}}
			draggable={false}
		/>
	);
}

/** The product's card fallback face: hue wash, favicon, nothing else. */
function CardFace({
	site,
	children,
}: {
	site: StageSite;
	children?: ReactNode;
}) {
	return (
		<div
			className="demo-face relative flex h-full w-full items-center justify-center"
			style={
				{
					"--demo-hue": demoHue(site.domain),
				} as CSSProperties
			}
		>
			{children}
		</div>
	);
}

export function DashCard({
	site,
	className,
	style,
}: {
	site: StageSite;
	className?: string;
	style?: CSSProperties;
}) {
	return (
		<div
			className={cn(
				"relative overflow-hidden rounded-(--shape-card) [--squircle-r:var(--shape-card-fallback,10px)]",
				"ktab-squircle",
				"shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14),0_10px_24px_-12px_rgb(4_8_18/0.55)]",
				className,
			)}
			style={style}
		>
			<CardFace site={site}>
				<SiteIcon domain={site.domain} size={44} className="drop-shadow-md" />
			</CardFace>
			<div className="absolute inset-x-0 bottom-0 flex h-7.5 items-center gap-1.5 bg-[linear-gradient(to_top,rgb(0_0_0/0.44),rgb(0_0_0/0)_110%)] px-2">
				<SiteIcon domain={site.domain} size={12} />
				<span className="truncate font-medium text-[11px] text-white">
					{site.title}
				</span>
			</div>
		</div>
	);
}

/** Closed folder in card mode: a stack behind, minis in front, a count badge. */
export function FolderCard({
	label,
	sites,
	more,
	className,
	style,
}: {
	label: string;
	sites: readonly StageSite[];
	more?: number;
	className?: string;
	style?: CSSProperties;
}) {
	const minis = sites.slice(0, 4);
	return (
		<div className={cn("relative", className)} style={style}>
			<div className="ktab-squircle absolute inset-x-2 -bottom-1.5 h-full rounded-(--shape-card) bg-black/35" />
			<div className="ktab-squircle absolute inset-x-1 -bottom-0.5 h-full rounded-(--shape-card) bg-black/45" />
			<div
				className={cn(
					"relative h-full overflow-hidden rounded-(--shape-card) [--squircle-r:var(--shape-card-fallback,10px)]",
					"ktab-squircle",
					"bg-[rgb(38_44_58/0.92)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16),0_10px_24px_-12px_rgb(4_8_18/0.6)]",
				)}
			>
				<div className="grid h-full w-full place-items-center">
					<div className="grid grid-cols-2 gap-1">
						{minis.map((site) => (
							<SiteIcon key={site.id} domain={site.domain} size={18} />
						))}
					</div>
				</div>
				<div className="absolute inset-x-0 bottom-0 flex h-7.5 items-center justify-center gap-1 bg-[linear-gradient(to_top,rgb(0_0_0/0.5),rgb(0_0_0/0)_110%)] px-2">
					<span className="font-medium text-[11px] text-white">{label}</span>
					{more ? (
						<span className="rounded-full bg-white/22 px-1 font-semibold text-[9px] text-white tabular-nums">
							{more}
						</span>
					) : null}
				</div>
			</div>
		</div>
	);
}

/** Icon-mode tile: the product's light machined face at the 104×124 cell. */
export function IconTile({
	site,
	className,
	style,
}: {
	site: StageSite;
	className?: string;
	style?: CSSProperties;
}) {
	return (
		<div
			className={cn("flex flex-col items-center gap-1.5", className)}
			style={style}
		>
			<div
				className={cn(
					"ktab-squircle flex h-[76px] w-[76px] items-center justify-center rounded-[23px] [--squircle-r:14px]",
					"bg-[linear-gradient(180deg,#f8f9fb_0%,#edf0f4_100%)]",
					"shadow-[0_10px_20px_-14px_rgb(4_8_18/0.55),0_1px_3px_rgb(4_8_18/0.16),inset_0_0_0_1px_rgb(91_103_121/0.14)]",
				)}
			>
				<SiteIcon domain={site.domain} size={44} />
			</div>
			<span className="max-w-[104px] truncate text-center font-medium text-[11px] text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.55)]">
				{site.title}
			</span>
		</div>
	);
}

/** Closed folder in icon mode: 3×3 minis inside one icon-sized squircle. */
export function FolderIconTile({
	label,
	sites,
	more,
	className,
	style,
}: {
	label: string;
	sites: readonly StageSite[];
	more?: number;
	className?: string;
	style?: CSSProperties;
}) {
	const minis = sites.slice(0, 9);
	return (
		<div
			className={cn("flex flex-col items-center gap-1.5", className)}
			style={style}
		>
			<div
				className={cn(
					"ktab-squircle relative flex h-[76px] w-[76px] items-center justify-center rounded-[23px] [--squircle-r:14px]",
					"bg-[linear-gradient(180deg,#eef1f6_0%,#e2e6ee_100%)]",
					"shadow-[0_10px_20px_-14px_rgb(4_8_18/0.55),0_1px_3px_rgb(4_8_18/0.16),inset_0_0_0_1px_rgb(91_103_121/0.16)]",
				)}
			>
				<div className="grid grid-cols-3 gap-[3px] p-1.5">
					{minis.map((site) => (
						<SiteIcon key={site.id} domain={site.domain} size={17} />
					))}
				</div>
				{more ? (
					<span className="absolute -top-1 -right-1 rounded-full bg-(--landing-accent) px-1.5 font-semibold text-[10px] text-white shadow-sm">
						{more}
					</span>
				) : null}
			</div>
			<span className="max-w-[104px] truncate text-center font-medium text-[11px] text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.55)]">
				{label}
			</span>
		</div>
	);
}

/** The 48px quick links rail that sits under search on the real dashboard. */
export function QuickLinks({
	sites,
	className,
}: {
	sites: readonly StageSite[];
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex items-center gap-1.5 rounded-full bg-black/22 p-1.5 ring-1 ring-white/12 backdrop-blur-md",
				className,
			)}
		>
			{sites.map((site) => (
				<div
					key={site.id}
					className="flex size-9 items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.94]"
				>
					<SiteIcon domain={site.domain} size={22} />
				</div>
			))}
		</div>
	);
}

/** The 56px search field, glass over wallpaper, white ink. */
export function SearchField({
	placeholder,
	value,
	caret,
	className,
	style,
}: {
	placeholder?: string;
	value?: string;
	caret?: boolean;
	className?: string;
	style?: CSSProperties;
}) {
	return (
		<div
			className={cn(
				"flex h-14 items-center gap-3 rounded-(--shape-search-collapsed,22px) [--squircle-r:var(--shape-section-fallback,13px)]",
				"ktab-squircle bg-white/14 ring-1 ring-white/22 backdrop-blur-xl",
				className,
			)}
			style={style}
		>
			{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
			<svg
				aria-hidden
				viewBox="0 0 20 20"
				className="ml-4.5 size-4.5 shrink-0 text-white/80"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.75"
				strokeLinecap="round"
			>
				<circle cx="9" cy="9" r="6" />
				<path d="m13.5 13.5 3.5 3.5" />
			</svg>
			{value !== undefined ? (
				<span className="text-[16px] text-white">
					{value}
					{caret ? (
						<span
							className="landing-blink ml-px inline-block h-[1.1em] w-[2px] translate-y-[3px] rounded-full bg-white/90"
							aria-hidden
						/>
					) : null}
				</span>
			) : (
				<span className="text-[16px] text-white/55">{placeholder}</span>
			)}
		</div>
	);
}

/** Clock + date + greeting, the product's wake hierarchy. */
export function ClockBlock({
	time,
	date,
	greeting,
	align = "center",
	size = "md",
	className,
}: {
	time: string;
	date: string;
	greeting?: string;
	align?: "center" | "left";
	size?: "md" | "sm";
	className?: string;
}) {
	const sm = size === "sm";
	return (
		<div
			className={cn(
				"flex flex-col gap-1",
				align === "center" ? "items-center text-center" : "items-start",
				className,
			)}
		>
			{greeting ? (
				<span
					className={cn(
						"ink-on-photo-muted font-medium tracking-[-0.015em]",
						sm ? "text-[15px]" : "text-[19px]",
					)}
				>
					{greeting}
				</span>
			) : null}
			<span
				className={cn(
					// `leading-none` must come after the arbitrary text size: when
					// tailwind-merge sees `text-[56px]` it treats it as a possible
					// line-height too, so a leading class listed earlier is dropped.
					"ink-on-photo font-semibold tabular-nums tracking-[-0.055em]",
					sm ? "text-[40px]" : "text-[56px]",
					"leading-none",
				)}
				style={{ textShadow: "0 2px 16px rgb(0 0 0 / 0.35)" }}
			>
				{time}
			</span>
			<span
				className={cn(
					"ink-on-photo-muted font-medium tracking-[-0.01em]",
					sm ? "text-[13px]" : "text-[15px]",
				)}
			>
				{date}
			</span>
		</div>
	);
}

/** The macOS arrow, drawn — an illustration, not the visitor's pointer. */
export function StageCursor({
	x,
	y,
	pressed,
	className,
}: {
	x: number;
	y: number;
	pressed?: boolean;
	className?: string;
}) {
	return (
		<div
			aria-hidden
			className={cn("pointer-events-none absolute z-30", className)}
			style={{
				left: x,
				top: y,
				transform: `translate(-2px, -2px) scale(${pressed ? 0.86 : 1})`,
				transition:
					"left 0.5s cubic-bezier(0.16,1,0.3,1), top 0.5s cubic-bezier(0.16,1,0.3,1), transform 0.12s ease-out",
			}}
		>
			{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
			<svg
				width="26"
				height="30"
				viewBox="0 0 26 30"
				style={{ filter: "drop-shadow(0 2px 4px rgb(0 0 0 / 0.4))" }}
			>
				<path
					d="M3 1.5 L3 22.5 L9 17.2 L12.6 25.6 Q13.2 27 14.6 26.4 L16.4 25.6 Q17.8 25 17.2 23.6 L13.6 15.4 L21.8 15.4 Z"
					fill="rgb(28 28 30 / 0.92)"
					stroke="white"
					strokeWidth="1.6"
					strokeLinejoin="round"
				/>
			</svg>
		</div>
	);
}

/** Toolbar pill — the product's capsule, here with quiet view controls. */
export function DashToolbar({
	className,
	right,
}: {
	className?: string;
	right?: ReactNode;
}) {
	return (
		<div
			className={cn(
				"flex h-9 items-center gap-1 rounded-full bg-black/24 px-2 ring-1 ring-white/14 backdrop-blur-xl",
				className,
			)}
		>
			{right}
		</div>
	);
}

export function ToolbarDot({ children }: { children?: ReactNode }) {
	return (
		<div className="flex h-6.5 items-center gap-1 rounded-full px-2 font-medium text-[11px] text-white/85">
			{children}
		</div>
	);
}
