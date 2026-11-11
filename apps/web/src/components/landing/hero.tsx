"use client";

import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { ArrowDown } from "lucide-react";
import type { MotionValue } from "motion/react";
import {
	motion,
	useReducedMotion,
	useScroll,
	useSpring,
	useTransform,
} from "motion/react";
import Image from "next/image";
import { useRef } from "react";

import { type HeroIcon, useHeroIcons } from "./hero-icons";
import { InstallCta } from "./install-cta";

/**
 * Each floating icon owns a position, a size and a depth. Depth scales both
 * the float amplitude and the scroll travel, so the cluster reads as a
 * shallow 3D arrangement rather than six copies of one animation.
 */
const FLOATERS = [
	{
		slot: 0,
		side: "left",
		left: "3%",
		top: "22%",
		size: 58,
		depth: 1.15,
		hideOnMobile: false,
	},
	{
		slot: 3,
		side: "left",
		left: "9%",
		bottom: "15%",
		size: 44,
		depth: 0.75,
		hideOnMobile: false,
	},
	{
		slot: 1,
		side: "left",
		left: "24%",
		top: "7%",
		size: 38,
		depth: 0.5,
		hideOnMobile: true,
	},
	{
		slot: 2,
		side: "right",
		right: "4%",
		top: "17%",
		size: 54,
		depth: 1.05,
		hideOnMobile: false,
	},
	{
		slot: 4,
		side: "right",
		right: "11%",
		bottom: "19%",
		size: 42,
		depth: 0.65,
		hideOnMobile: false,
	},
	{
		slot: 5,
		side: "right",
		right: "25%",
		top: "9%",
		size: 36,
		depth: 0.45,
		hideOnMobile: true,
	},
] as const;

export function Hero() {
	const stageRef = useRef<HTMLDivElement>(null);
	const icons = useHeroIcons();
	const reduce = useReducedMotion();

	const { scrollYProgress } = useScroll({
		target: stageRef,
		offset: ["start start", "end start"],
	});
	const progress = useSpring(scrollYProgress, {
		stiffness: 140,
		damping: 26,
		mass: 0.4,
	});

	// The wallpaper drifts a fraction of the icons' travel: the stage recedes,
	// the icons leave. Transforms and opacity only — never layout.
	const wallpaperY = useTransform(progress, [0, 1], [0, 48]);
	const wallpaperScale = useTransform(progress, [0, 1], [1.04, 1.1]);

	return (
		<section id="top" aria-labelledby="hero-title" className="relative">
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)] pt-[calc(var(--landing-nav-height)+2.25rem)]">
				<div ref={stageRef} className="relative">
					<FloatingIconLayer
						icons={icons}
						progress={progress}
						reduce={reduce}
					/>

					<div
						data-on-photo
						className={cn(
							"relative overflow-hidden bg-[#101014]",
							ktabShape("panel"),
							"shadow-[0_40px_120px_-40px_rgb(0_0_0/0.55),0_2px_10px_-4px_rgb(0_0_0/0.2)]",
						)}
					>
						<motion.div
							aria-hidden
							className="absolute inset-0"
							style={
								reduce ? undefined : { y: wallpaperY, scale: wallpaperScale }
							}
						>
							<Image
								src="/wallpapers/matterhorn-at-dusk.jpg"
								alt=""
								fill
								priority
								sizes="(max-width: 1280px) 100vw, 1216px"
								className="object-cover object-center"
							/>
						</motion.div>

						{/* Legibility: a soft vignette plus a low centre scrim, tuned so
                the photograph still reads at full brightness. */}
						<div
							aria-hidden
							className="absolute inset-0 bg-[radial-gradient(75%_60%_at_50%_46%,rgb(0_0_0/0.34),transparent_72%)]"
						/>
						<div
							aria-hidden
							className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/45"
						/>

						<div className="relative z-10 flex min-h-[clamp(33rem,74svh,45rem)] flex-col items-center justify-center px-5 pt-14 pb-16 text-center sm:px-8">
							<motion.p
								initial={
									reduce ? false : { opacity: 0, y: 10, filter: "blur(4px)" }
								}
								animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
								transition={{
									duration: 0.5,
									ease: [0.16, 1, 0.3, 1],
									delay: 0.05,
								}}
								className="ink-on-photo-muted font-medium text-[11px] uppercase tracking-[0.18em] sm:text-xs"
							>
								kTab — Personal Browser Dashboard
							</motion.p>

							<motion.h1
								id="hero-title"
								initial={
									reduce ? false : { opacity: 0, y: 14, filter: "blur(6px)" }
								}
								animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
								transition={{
									duration: 0.7,
									ease: [0.16, 1, 0.3, 1],
									delay: 0.12,
								}}
								className="ink-on-photo mt-5 max-w-[52rem] text-balance font-semibold text-[clamp(2.6rem,6.2vw,5.4rem)] leading-[1.02] tracking-[-0.035em]"
							>
								Your browser,
								<span className="mx-2 inline-flex translate-y-[0.06em] items-center gap-1.5 align-middle sm:mx-3 sm:gap-2">
									<InlineIcon icon={icons[0]} />
									<InlineIcon icon={icons[1]} />
								</span>
								at home.
							</motion.h1>

							<motion.p
								initial={
									reduce ? false : { opacity: 0, y: 12, filter: "blur(4px)" }
								}
								animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
								transition={{
									duration: 0.6,
									ease: [0.16, 1, 0.3, 1],
									delay: 0.2,
								}}
								className="ink-on-photo-muted mt-6 max-w-[34rem] text-pretty text-[15px] leading-[1.6] sm:text-[17px]"
							>
								A quiet, personal dashboard for every new tab. Real screenshots,
								nested folders, and complete control over what you see first —
								stored on your device, never on a server.
							</motion.p>

							<motion.div
								initial={
									reduce ? false : { opacity: 0, y: 12, filter: "blur(4px)" }
								}
								animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
								transition={{
									duration: 0.6,
									ease: [0.16, 1, 0.3, 1],
									delay: 0.28,
								}}
								className="mt-9 flex w-full flex-col items-center gap-4"
							>
								<InstallCta tone="photo" />
								<a
									href="#product"
									className="group inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-[13px] text-white/78 transition-colors duration-150 ease-out hover:text-white"
								>
									Explore the interactive dashboard
									<ArrowDown
										aria-hidden
										className="size-3.5 transition-transform duration-200 ease-out group-hover:translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
									/>
								</a>
							</motion.div>
						</div>

						{/* The stage dissolves into the page instead of ending on a hard
                photographic edge. */}
						<div
							aria-hidden
							className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background/25 to-transparent"
						/>
					</div>
				</div>
			</div>
		</section>
	);
}

function InlineIcon({ icon }: { icon: HeroIcon | undefined }) {
	if (!icon) return null;
	return (
		<Image
			src={icon.src}
			alt=""
			width={40}
			height={40}
			unoptimized
			className="size-[0.62em] rounded-[24%] shadow-[0_8px_24px_-8px_rgb(0_0_0/0.55)]"
		/>
	);
}

function FloatingIconLayer({
	icons,
	progress,
	reduce,
}: {
	icons: readonly HeroIcon[];
	progress: MotionValue<number>;
	reduce: boolean | null;
}) {
	return (
		<div aria-hidden className="pointer-events-none absolute inset-0 z-20">
			{FLOATERS.map((floater, index) => {
				const icon = icons[floater.slot % icons.length];
				if (!icon) return null;
				return (
					<FloatingIcon
						key={`${floater.slot}-${index}`}
						icon={icon}
						floater={floater}
						index={index}
						progress={progress}
						reduce={reduce}
					/>
				);
			})}
		</div>
	);
}

function FloatingIcon({
	icon,
	floater,
	index,
	progress,
	reduce,
}: {
	icon: HeroIcon;
	floater: (typeof FLOATERS)[number];
	index: number;
	progress: MotionValue<number>;
	reduce: boolean | null;
}) {
	const y = useTransform(progress, [0, 1], [0, -150 * floater.depth]);
	const x = useTransform(
		progress,
		[0, 1],
		[0, (floater.side === "left" ? -44 : 44) * floater.depth],
	);
	const opacity = useTransform(progress, [0, 0.5], [1, 0]);
	const scale = useTransform(progress, [0, 1], [1, 0.88]);

	const position =
		floater.side === "left" ? { left: floater.left } : { right: floater.right };

	return (
		<motion.div
			className={cn(
				"absolute hidden",
				floater.hideOnMobile ? "lg:block" : "md:block",
			)}
			style={{
				...position,
				top: "top" in floater ? floater.top : undefined,
				bottom: "bottom" in floater ? floater.bottom : undefined,
			}}
		>
			<motion.div style={reduce ? undefined : { y, x, opacity, scale }}>
				<motion.div
					animate={
						reduce
							? undefined
							: { y: [0, -7, 0], rotate: [0, index % 2 === 0 ? 1.4 : -1.4, 0] }
					}
					transition={{
						duration: 7 + index * 0.9,
						repeat: Number.POSITIVE_INFINITY,
						ease: "easeInOut",
						delay: index * 0.4,
					}}
				>
					<Image
						src={icon.src}
						alt=""
						width={floater.size}
						height={floater.size}
						unoptimized
						style={{ width: floater.size, height: floater.size }}
						className="rounded-[24%] shadow-[0_18px_40px_-14px_rgb(0_0_0/0.65),0_2px_6px_rgb(0_0_0/0.25)]"
					/>
				</motion.div>
			</motion.div>
		</motion.div>
	);
}
