"use client";

import { cn } from "@ktab/ui/lib/utils";
import { Menu, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { GITHUB_URL } from "@/lib/install";

/**
 * The L2 navigation: a flat, borderless bar with the wordmark on the left,
 * four links in the centre and one dark pill on the right. The links follow
 * the current kTab destinations; Pricing and FAQ land on the L1 sections.
 */
const NAV_ITEMS = [
	{ label: "What's New", href: "/whats-new" },
	{ label: "Blog", href: "/blog" },
	{ label: "Pricing", href: "/pricing" },
	{ label: "FAQ", href: "/faq" },
] as const;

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
	return {
		current: active ? ("page" as const) : undefined,
		tone: active ? "font-medium text-foreground" : "text-foreground/80",
	};
}

export function LandingNav() {
	const pathname = usePathname();
	const [menuOpen, setMenuOpen] = useState(false);
	const menuButtonRef = useRef<HTMLButtonElement | null>(null);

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
		<header className="relative z-20 w-full">
			<nav
				aria-label="Main"
				className="mx-auto hidden w-full max-w-7xl items-center justify-between gap-4 px-8 py-6 md:flex"
			>
				<Link
					href="/"
					aria-label="kTab home"
					aria-current={pathname === "/" ? "page" : undefined}
					className="flex shrink-0 items-center text-foreground"
				>
					<Wordmark />
				</Link>

				<div className="flex items-center gap-8">
					{NAV_ITEMS.map((item) => {
						const state = navItemState(pathname, item.href);
						return (
							<Link
								key={item.href}
								href={item.href}
								aria-current={state.current}
								className={cn(
									"text-sm transition-opacity duration-150 hover:opacity-70",
									state.tone,
								)}
							>
								{item.label}
							</Link>
						);
					})}
				</div>

				<a
					href={GITHUB_URL}
					target="_blank"
					rel="noreferrer"
					className="inline-flex h-9 items-center rounded-full bg-foreground px-4 font-medium text-background text-sm transition-opacity duration-150 hover:opacity-90"
				>
					Get kTab
				</a>
			</nav>

			<nav
				aria-label="Main, mobile"
				className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-6 py-5 md:hidden"
			>
				<Link
					href="/"
					aria-label="kTab home"
					aria-current={pathname === "/" ? "page" : undefined}
					className="text-foreground"
				>
					<Wordmark />
				</Link>
				<button
					ref={menuButtonRef}
					type="button"
					aria-expanded={menuOpen}
					aria-controls="l1-mobile-menu"
					aria-label={menuOpen ? "Close menu" : "Open menu"}
					onClick={() => setMenuOpen((open) => !open)}
					className="flex size-9 items-center justify-center rounded-md text-foreground"
				>
					{menuOpen ? <X className="size-6" /> : <Menu className="size-6" />}
				</button>
			</nav>

			<AnimatePresence>
				{menuOpen ? (
					<motion.div
						id="l1-mobile-menu"
						initial={{ opacity: 0, y: -8 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: -8 }}
						transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
						className="absolute inset-x-3 top-18 z-30 flex flex-col gap-1 rounded-2xl border bg-background/95 p-4 shadow-lg backdrop-blur-md"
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
										state.tone,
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
