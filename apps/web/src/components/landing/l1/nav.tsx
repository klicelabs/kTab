"use client";

import { EASE } from "@ktab/ui/lib/motion";
import { cn } from "@ktab/ui/lib/utils";
import { Menu, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type RefObject, useEffect, useRef, useState } from "react";

import { InstallCtaLink, NavCtaLink } from "./install-cta";

/**
 * The landing navigation is one surface in two states. At the top of the page
 * it is the wide, transparent bar that sits over the hero; scrolled, the same
 * surface contracts into a slim frosted capsule. Only the surface's width and
 * height animate. Its two content layers crossfade in place, so no label is
 * ever re-laid-out, squeezed or re-letter-spaced during the morph.
 *
 * Both layers stay mounted, so the node never remounts: one navigation
 * landmark, one focus order and the active link survive the transition. The
 * inactive layer is inert, which keeps its duplicate links out of the focus
 * order and the accessibility tree.
 */
const NAV_ITEMS = [
	{ label: "What's New", href: "/whats-new" },
	{ label: "Blog", href: "/blog" },
	{ label: "Pricing", href: "/pricing" },
	{ label: "FAQ", href: "/faq" },
] as const;

/** Scroll distance that docks the capsule, with a dead zone against flicker. */
const DOCK_ENTER = 44;
const DOCK_EXIT = 24;

/** The surface contracts over a long expo; the contents swap inside it. */
const SURFACE_FADE =
	"transition-opacity duration-[200ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none";
const LAYER_IN =
	"pointer-events-auto opacity-100 delay-[120ms] duration-[220ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none";
const LAYER_OUT =
	"pointer-events-none opacity-0 duration-[140ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none";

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

function WordmarkLink({ pathname }: { pathname: string }) {
	return (
		<Link
			href="/"
			aria-label="kTab home"
			aria-current={pathname === "/" ? "page" : undefined}
			className="flex shrink-0 items-center text-foreground"
		>
			<Wordmark />
		</Link>
	);
}

function MenuButton({
	open,
	onClick,
	buttonRef,
}: {
	open: boolean;
	onClick: () => void;
	buttonRef: RefObject<HTMLButtonElement | null>;
}) {
	return (
		<button
			ref={buttonRef}
			type="button"
			aria-expanded={open}
			aria-controls="l1-mobile-menu"
			aria-label={open ? "Close menu" : "Open menu"}
			onClick={onClick}
			className="flex size-9 items-center justify-center rounded-[var(--landing-radius-chrome)] text-foreground md:hidden"
		>
			{open ? <X className="size-6" /> : <Menu className="size-6" />}
		</button>
	);
}

export function LandingNav() {
	const pathname = usePathname();
	const [menuOpen, setMenuOpen] = useState(false);
	const [docked, setDocked] = useState(false);
	const reduceMotion = useReducedMotion();
	const expandedMenuButtonRef = useRef<HTMLButtonElement | null>(null);
	const dockedMenuButtonRef = useRef<HTMLButtonElement | null>(null);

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
				const activeButton = docked
					? dockedMenuButtonRef
					: expandedMenuButtonRef;
				activeButton.current?.focus();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [menuOpen, docked]);

	const toggleMenu = () => setMenuOpen((open) => !open);

	return (
		<header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-2.5 pt-2.5 lg:px-4 lg:pt-4">
			<nav
				aria-label="Main"
				data-docked={docked}
				className="landing-nav-surface pointer-events-auto relative mx-auto flex items-center justify-center rounded-full"
			>
				{/* The capsule frost. It fades in under the expanding content and
				    carries the 1px rim; the CTA itself stays flat. */}
				<span
					aria-hidden
					className={cn(
						"pointer-events-none absolute inset-0 rounded-full bg-white/85 shadow-[0_16px_40px_-18px_rgb(0_0_0/0.3)] ring-1 ring-black/8 dark:bg-[#121212]/85 dark:shadow-[0_18px_44px_-18px_rgb(0_0_0/0.8)] dark:ring-white/12",
						SURFACE_FADE,
						docked
							? "opacity-100 backdrop-blur-xl"
							: "opacity-0 backdrop-blur-none",
					)}
				/>

				{/* Expanded: the wide bar that sits over the hero. */}
				<div
					inert={docked}
					className={cn(
						"absolute inset-0 flex items-center justify-between overflow-hidden rounded-full px-6 md:px-8",
						"text-foreground",
						SURFACE_FADE,
						docked ? LAYER_OUT : LAYER_IN,
					)}
				>
					<WordmarkLink pathname={pathname} />

					<div className="hidden items-center gap-8 md:flex">
						{NAV_ITEMS.map((item) => {
							const state = navItemState(pathname, item.href);
							return (
								<Link
									key={item.href}
									href={item.href}
									aria-current={state.current}
									className={cn(
										"text-sm transition-opacity duration-[160ms] ease-[var(--ease-out-expo)] hover:opacity-70 motion-reduce:transition-none",
										state.active
											? "font-medium text-foreground"
											: "text-foreground/80",
									)}
								>
									{item.label}
								</Link>
							);
						})}
					</div>

					<div className="flex shrink-0 items-center gap-2">
						<div className="hidden md:block">
							<NavCtaLink />
						</div>
						<MenuButton
							open={menuOpen}
							onClick={toggleMenu}
							buttonRef={expandedMenuButtonRef}
						/>
					</div>
				</div>

				{/* Compact: the docked capsule. Same objects, tighter step. */}
				<div
					inert={!docked}
					className={cn(
						"absolute inset-0 flex items-center justify-between overflow-hidden rounded-full px-3 md:px-4",
						"text-foreground",
						SURFACE_FADE,
						docked ? LAYER_IN : LAYER_OUT,
					)}
				>
					<WordmarkLink pathname={pathname} />

					<div className="hidden items-center gap-0.5 md:flex">
						{NAV_ITEMS.map((item) => {
							const state = navItemState(pathname, item.href);
							return (
								<Link
									key={item.href}
									href={item.href}
									aria-current={state.current}
									className={cn(
										"relative rounded-full px-3 py-1.5 font-medium text-[13.5px] transition-colors duration-[160ms] ease-[var(--ease-out-expo)] motion-reduce:transition-none",
										state.active
											? "text-foreground"
											: "text-foreground/64 hover:text-foreground",
									)}
								>
									{item.label}
									{state.active ? (
										<span
											aria-hidden
											className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-foreground"
										/>
									) : null}
								</Link>
							);
						})}
					</div>

					<div className="flex shrink-0 items-center gap-1">
						<div className="hidden md:block">
							<NavCtaLink />
						</div>
						<MenuButton
							open={menuOpen}
							onClick={toggleMenu}
							buttonRef={dockedMenuButtonRef}
						/>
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
						className="pointer-events-auto absolute inset-x-3 top-18 z-30 flex flex-col gap-1 rounded-[var(--landing-radius-chrome)] border bg-background/95 p-4 shadow-lg backdrop-blur-md"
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
										"rounded-[var(--landing-radius-chrome)] px-3 py-2.5 text-base hover:bg-muted/60",
										state.active
											? "font-medium text-foreground"
											: "text-foreground/80",
									)}
								>
									{item.label}
								</Link>
							);
						})}
						<InstallCtaLink
							className="landing-cta mt-2 w-full"
							onClick={() => setMenuOpen(false)}
						/>
					</motion.div>
				) : null}
			</AnimatePresence>
		</header>
	);
}
