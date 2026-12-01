"use client";

import { EASE } from "@ktab/ui/lib/motion";
import { cn } from "@ktab/ui/lib/utils";
import { Menu, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { GITHUB_URL } from "@/lib/install";

/**
 * The landing navigation is one node in two states. At the top of the page it
 * is the wide, transparent bar that sits inside the hero frame; scrolled, the
 * same bar becomes a slim frosted capsule fixed to the viewport. The node
 * never remounts, so there is one navigation landmark, one focus order and the
 * active link survives the morph.
 */
const NAV_ITEMS = [
	{ label: "What's New", href: "/whats-new" },
	{ label: "Blog", href: "/blog" },
	{ label: "Pricing", href: "/pricing" },
	{ label: "FAQ", href: "/faq" },
] as const;

/** Scroll distance that docks the pill, with a dead zone against flicker. */
const DOCK_ENTER = 44;
const DOCK_EXIT = 24;

/*
 * Width and height are the one layout exception here: the bar must reflow its
 * text into an intrinsic-width capsule, and a transform scale would also
 * scale the wordmark and the 1px rim. A CSS transition keeps the motion
 * retargetable when the threshold is crossed twice.
 *
 * Durations are the codebase's named steps: 260ms = DURATION.panel for the
 * dock, 220ms = DURATION.navigation for the undock. The morph uses the
 * on-screen movement curve; opacity uses the entrance/exit curve.
 */
const UNDOCK_MORPH =
	"transition-[max-width,height,padding-left,padding-right] duration-[220ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none";
const DOCK_MORPH =
	"transition-[max-width,height,padding-left,padding-right] duration-[260ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none";
const DOCK_CONTENT =
	"transition-[gap] duration-[220ms] delay-[40ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none";
const UNDOCK_CONTENT =
	"transition-[gap] duration-[220ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none";

/**
 * The kTab lockup: the symbol sits directly on the navbar, with no plate or
 * container, so the mark and the wordmark read as one object.
 */
function Wordmark() {
	return (
		<span className="flex items-center gap-1.5">
			{/* biome-ignore lint/performance/noImgElement: fixed-size brand mark */}
			<img
				src="/brand/ktab-symbol.svg"
				alt=""
				width={28}
				height={24}
				className="h-6 w-auto shrink-0"
				draggable={false}
			/>
			<span className="font-medium font-sans text-[24px] leading-none tracking-[-0.05em]">
				kTab
			</span>
		</span>
	);
}

/** One source for the navbar's current-page treatment, shared by both maps. */
function navItemState(pathname: string, href: string) {
	const active = pathname === href;
	return { active, current: active ? ("page" as const) : undefined };
}

/**
 * Reserves the bar's height where it used to sit in the page flow, so moving
 * the fixed navbar out of the frame does not shift the hero or a subpage.
 */
export function LandingNavSpacer() {
	return <div aria-hidden className="h-[76px] md:h-[84px]" />;
}

export function LandingNav() {
	const pathname = usePathname();
	const [menuOpen, setMenuOpen] = useState(false);
	const [docked, setDocked] = useState(false);
	const reduceMotion = useReducedMotion();
	const menuButtonRef = useRef<HTMLButtonElement | null>(null);

	// Dock once the page has scrolled past the bar, with a dead zone so the
	// state does not flicker while the page settles around the threshold.
	useEffect(() => {
		const update = () => {
			setDocked((wasDocked) =>
				wasDocked ? window.scrollY > DOCK_EXIT : window.scrollY > DOCK_ENTER,
			);
		};
		update();
		window.addEventListener("scroll", update, { passive: true });
		return () => window.removeEventListener("scroll", update);
	}, []);

	// The menu never travels with a navigation.
	useEffect(() => {
		setMenuOpen(false);
	}, [pathname]);

	useEffect(() => {
		if (!menuOpen) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setMenuOpen(false);
				menuButtonRef.current?.focus();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [menuOpen]);

	return (
		<header
			className={cn(
				"pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center",
				docked ? "px-5 pt-5" : "px-2.5 pt-2.5 lg:px-4 lg:pt-4",
			)}
		>
			<nav
				aria-label="Main"
				className={cn(
					"pointer-events-auto relative mx-auto flex w-full items-center justify-between gap-x-10",
					docked ? DOCK_MORPH : UNDOCK_MORPH,
					docked
						? "h-12 max-w-[168px] gap-x-0 px-3 md:max-w-[533px]"
						: "h-[76px] max-w-7xl px-6 py-5 md:h-[84px] md:px-8 md:py-6",
				)}
			>
				{/* The docked surface: a mostly opaque frost, not a refractive
				    glass. It carries the capsule, the 1px rim and one soft shadow,
				    and fades in as the bar morphs into its shape. The CTA itself
				    carries no shadow. */}
				<span
					aria-hidden
					className={cn(
						"pointer-events-none absolute inset-0 rounded-full bg-white/85 shadow-[0_16px_40px_-18px_rgb(0_0_0/0.3)] ring-1 ring-black/8 transition-opacity motion-reduce:transition-none dark:bg-[#121212]/85 dark:shadow-[0_18px_44px_-18px_rgb(0_0_0/0.8)] dark:ring-white/12",
						docked
							? "opacity-100 backdrop-blur-xl duration-[260ms] ease-[var(--ease-out-expo)]"
							: "opacity-0 duration-[220ms] ease-[var(--ease-out-expo)]",
					)}
				/>

				<div
					className={cn(
						"relative z-10 flex w-full items-center justify-between text-foreground",
						docked
							? cn("gap-x-6", DOCK_CONTENT)
							: cn("gap-x-10", UNDOCK_CONTENT),
					)}
				>
					<Link
						href="/"
						aria-label="kTab home"
						aria-current={pathname === "/" ? "page" : undefined}
						className="flex shrink-0 items-center text-foreground"
					>
						<Wordmark />
					</Link>

					<div
						className={cn(
							"hidden shrink-0 items-center md:flex",
							docked ? cn("gap-1", DOCK_CONTENT) : cn("gap-8", UNDOCK_CONTENT),
						)}
					>
						{NAV_ITEMS.map((item) => {
							const state = navItemState(pathname, item.href);
							return (
								<Link
									key={item.href}
									href={item.href}
									aria-current={state.current}
									className={cn(
										"relative transition-[padding,color] duration-[220ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none",
										docked
											? cn(
													"px-3 py-1.5 font-medium text-[13.5px]",
													"delay-[40ms]",
													state.active
														? "text-foreground"
														: "text-foreground/64 hover:text-foreground",
												)
											: cn(
													"text-sm hover:opacity-70",
													state.active
														? "font-medium text-foreground"
														: "text-foreground/80",
												),
									)}
								>
									{item.label}
									{docked && state.active ? (
										<span
											aria-hidden
											className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-foreground"
										/>
									) : null}
								</Link>
							);
						})}
					</div>

					<div className="flex shrink-0 items-center">
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							className="hidden h-9 items-center rounded-full bg-foreground px-4 font-medium text-background text-sm transition-opacity duration-150 hover:opacity-90 md:inline-flex"
						>
							Get kTab
						</a>
						<button
							ref={menuButtonRef}
							type="button"
							aria-expanded={menuOpen}
							aria-controls="l1-mobile-menu"
							aria-label={menuOpen ? "Close menu" : "Open menu"}
							onClick={() => setMenuOpen((open) => !open)}
							className="flex size-9 items-center justify-center rounded-md text-foreground md:hidden"
						>
							{menuOpen ? (
								<X className="size-6" />
							) : (
								<Menu className="size-6" />
							)}
						</button>
					</div>
				</div>
			</nav>

			<AnimatePresence>
				{menuOpen ? (
					<motion.div
						id="l1-mobile-menu"
						initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
						animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
						exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
						transition={{ duration: 0.2, ease: EASE.out }}
						className="pointer-events-auto absolute inset-x-3 top-18 z-30 flex flex-col gap-1 rounded-2xl border bg-background/95 p-4 shadow-lg backdrop-blur-md"
					>
						{NAV_ITEMS.map((item) => {
							const state = navItemState(pathname, item.href);
							return (
								<Link
									key={item.href}
									href={item.href}
									aria-current={state.current}
									onClick={() => setMenuOpen(false)}
									className={cn(
										"rounded-md px-3 py-2.5 text-base hover:bg-muted/60",
										state.active
											? "font-medium text-foreground"
											: "text-foreground/80",
									)}
								>
									{item.label}
								</Link>
							);
						})}
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							onClick={() => setMenuOpen(false)}
							className="mt-2 flex h-10 items-center justify-center rounded-full bg-foreground font-medium text-background text-sm"
						>
							Get kTab
						</a>
					</motion.div>
				) : null}
			</AnimatePresence>
		</header>
	);
}
