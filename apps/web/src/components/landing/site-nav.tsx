"use client";

import { LiquidGlass } from "@ktab/ui/components/liquid-glass";
import { cn } from "@ktab/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { GITHUB_URL } from "@/lib/install";
import { BrandTile } from "./brand-tile";
import {
	NAV_LOGO_SLOT_ID,
	NAV_NAME_SLOT_ID,
	useNavDocked,
	useNavLogoOpacity,
} from "./logo-flight";

/**
 * The floating Liquid Glass pill — the product's own toolbar material.
 *
 * Compact while the mark lives in the hero: just links, the repository,
 * and one call to action. When the scrolled mark docks (logo-flight.ts)
 * the pill grows to fit the logo and wordmark — the slot collapses to
 * zero width until then, so nothing is reserved, and expands through a
 * grid transition when it lands. On small screens the links fold into a
 * menu instead.
 */
const NAV_LINKS = [
	{ href: "/", label: "Home" },
	{ href: "/whats-new", label: "What's new" },
	{ href: "/blog", label: "Blog" },
	{ href: "/pricing", label: "Pricing" },
] as const;

export function SiteNav() {
	const pathname = usePathname();
	const docked = useNavDocked();
	const navLogoOpacity = useNavLogoOpacity();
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

	const links = (
		<ul className="flex items-center">
			{NAV_LINKS.map((link) => {
				const active =
					link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
				return (
					<li key={link.href}>
						<Link
							href={link.href}
							aria-current={active ? "page" : undefined}
							onClick={() => setMenuOpen(false)}
							className={cn(
								"relative block rounded-full px-3 py-1.5 font-medium text-[13.5px] transition-colors duration-150",
								active ? "text-white" : "text-white/64 hover:text-white",
							)}
						>
							{link.label}
							{active ? (
								<motion.span
									layoutId="nav-active-dot"
									className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-(--landing-accent)"
									transition={{
										type: "spring",
										stiffness: 520,
										damping: 40,
									}}
								/>
							) : null}
						</Link>
					</li>
				);
			})}
		</ul>
	);

	return (
		<header className="pointer-events-none fixed inset-x-0 top-(--landing-nav-inset) z-50 flex justify-center px-(--landing-gutter)">
			<div className="pointer-events-auto relative">
				<LiquidGlass
					shape="none"
					blur={10}
					saturation={1.15}
					brightness={0.92}
					style={
						{
							"--liquid-glass-rim-width": "1px",
							"--liquid-glass-rim-light": "rgba(255,255,255,0.32)",
						} as React.CSSProperties
					}
					className="ktab-toolbar-pill relative flex h-12 items-center gap-1 rounded-full bg-black/46 py-1 pr-1.5 pl-3 text-white shadow-[0_16px_40px_-16px_rgb(0_0_0/0.6)] ring-1 ring-white/[0.14]"
				>
					{/* The flight's measuring ruler: sits exactly where the mark
					    will dock (left padding, vertically centered) and is never
					    collapsed, so the geometry stays measurable while the real
					    slot is width-zero. The name ruler mirrors it at the slot's
					    right edge plus the link gap. */}
					<span
						id={NAV_LOGO_SLOT_ID}
						aria-hidden
						className="pointer-events-none absolute top-1/2 left-[14px] flex size-6.5 -translate-y-1/2"
					/>
					<span
						id={NAV_NAME_SLOT_ID}
						aria-hidden
						className="pointer-events-none invisible absolute top-1/2 left-[48px] -translate-y-1/2 whitespace-nowrap font-heading font-semibold text-[15px] tracking-[-0.02em]"
					>
						kTab
					</span>

					{/* The landing pad for the hero's flying mark. Collapsed to
					    zero width while the mark lives in the hero; the grid
					    expands it when it docks, so the pill grows instead of
					    reserving dead space. */}
					<div
						aria-hidden={!docked}
						className="grid transition-[grid-template-columns] duration-300 ease-out"
						style={{ gridTemplateColumns: docked ? "1fr" : "0fr" }}
					>
						<div className="min-w-0 overflow-hidden">
							<Link
								href="/"
								tabIndex={docked ? 0 : -1}
								aria-hidden={!docked}
								aria-label="kTab home"
								className="flex items-center gap-2 whitespace-nowrap rounded-full pr-2 pl-0.5"
							>
								<motion.span
									style={{ opacity: navLogoOpacity }}
									className="flex"
								>
									<BrandTile size={26} elevated={false} />
								</motion.span>
								<motion.span
									style={{ opacity: navLogoOpacity }}
									className="font-heading font-semibold text-[15px] tracking-[-0.02em]"
								>
									kTab
								</motion.span>
							</Link>
						</div>
					</div>

					<nav aria-label="Sections" className="hidden sm:block">
						{links}
					</nav>

					<div className="ml-auto flex items-center gap-1 sm:ml-2">
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							aria-label="kTab on GitHub"
							className="flex size-9 items-center justify-center rounded-full text-white/72 transition-colors duration-150 hover:bg-white/[0.1] hover:text-white"
						>
							{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
							<svg
								viewBox="0 0 16 16"
								aria-hidden
								className="size-4"
								fill="currentColor"
							>
								<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
							</svg>
						</a>
						<a
							href="#download"
							className={
								"inline-flex h-8.5 items-center rounded-full bg-(--landing-accent) px-4 font-medium text-[13px] text-white transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96]"
							}
						>
							Install kTab
						</a>
						<button
							ref={menuButtonRef}
							type="button"
							aria-expanded={menuOpen}
							aria-controls="mobile-menu"
							aria-label={menuOpen ? "Close menu" : "Open menu"}
							onClick={() => setMenuOpen((prev) => !prev)}
							className="flex size-8 items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/[0.1] sm:hidden"
						>
							{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
							<svg
								viewBox="0 0 20 20"
								aria-hidden
								className="size-4.5"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.6"
								strokeLinecap="round"
							>
								{menuOpen ? (
									<path d="m5 5 10 10M15 5 5 15" />
								) : (
									<path d="M3 6h14M3 10h14M3 14h14" />
								)}
							</svg>
						</button>
					</div>
				</LiquidGlass>

				<AnimatePresence>
					{menuOpen ? (
						<motion.div
							id="mobile-menu"
							initial={{ opacity: 0, y: -6, scale: 0.98 }}
							animate={{ opacity: 1, y: 0, scale: 1 }}
							exit={{ opacity: 0, y: -4, scale: 0.98 }}
							transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
							className="ktab-squircle absolute inset-x-0 top-14 origin-top rounded-(--shape-section) bg-[#1c1c1c]/96 p-2 shadow-menu ring-1 ring-white/[0.08] [--squircle-r:var(--shape-section-fallback,16px)]"
						>
							<nav aria-label="Sections, mobile">
								<ul className="flex flex-col">
									{NAV_LINKS.map((link) => {
										const active =
											link.href === "/"
												? pathname === "/"
												: pathname.startsWith(link.href);
										return (
											<li key={link.href}>
												<Link
													href={link.href}
													aria-current={active ? "page" : undefined}
													onClick={() => setMenuOpen(false)}
													className={cn(
														"flex items-center justify-between rounded-(--shape-control) px-3 py-2.5 font-medium text-[15px] transition-colors duration-150",
														active
															? "bg-white/[0.08] text-white"
															: "text-white/72 hover:bg-white/[0.06] hover:text-white",
													)}
												>
													{link.label}
													{active ? (
														<span
															aria-hidden
															className="size-1.5 rounded-full bg-(--landing-accent)"
														/>
													) : null}
												</Link>
											</li>
										);
									})}
								</ul>
							</nav>
						</motion.div>
					) : null}
				</AnimatePresence>
			</div>
		</header>
	);
}
