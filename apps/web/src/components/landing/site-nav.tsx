"use client";

import { LiquidGlass } from "@ktab/ui/components/liquid-glass";
import { glassVariantStyles } from "@ktab/ui/lib/glass-variants";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { Menu, Monitor, Moon, Sun, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef, useState } from "react";

const SECTIONS = [
	{ id: "product", label: "Product" },
	{ id: "features", label: "Features" },
	{ id: "customize", label: "Customize" },
	{ id: "privacy", label: "Privacy" },
	{ id: "download", label: "Download" },
] as const;

const THEME_OPTIONS = [
	{ id: "system", label: "System", Icon: Monitor },
	{ id: "light", label: "Light", Icon: Sun },
	{ id: "dark", label: "Dark", Icon: Moon },
] as const;

export function SiteNav() {
	const [active, setActive] = useState<string | null>(null);
	const [open, setOpen] = useState(false);
	const menuButtonRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);

	// Scroll spy: the section crossing the middle band of the viewport owns
	// the active state. One observer, no scroll listeners.
	useEffect(() => {
		const elements = SECTIONS.map(({ id }) =>
			document.getElementById(id),
		).filter((element): element is HTMLElement => element !== null);
		if (elements.length === 0) return;

		const observer = new IntersectionObserver(
			(entries) => {
				const visible = entries
					.filter((entry) => entry.isIntersecting)
					.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
				const first = visible[0];
				if (first) setActive(first.target.id);
			},
			{ rootMargin: "-42% 0px -52% 0px", threshold: 0 },
		);

		for (const element of elements) observer.observe(element);
		return () => observer.disconnect();
	}, []);

	const closeMenu = useCallback(() => {
		setOpen(false);
		menuButtonRef.current?.focus();
	}, []);

	// Escape closes the panel and returns focus to the trigger.
	useEffect(() => {
		if (!open) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				closeMenu();
			}
		};
		document.addEventListener("keydown", onKeyDown);
		panelRef.current?.querySelector<HTMLElement>("a, button")?.focus();
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [closeMenu, open]);

	return (
		<header className="fixed inset-x-0 top-3 z-50 flex justify-center px-[var(--landing-gutter)]">
			<div className="flex w-full max-w-[var(--landing-container)] flex-col gap-2">
				<LiquidGlass
					blur={6}
					saturation={1.5}
					shape="toolbar"
					className={cn(
						"w-full",
						"bg-white/62 dark:bg-[#1c1c1c]/68",
						"shadow-[0_10px_40px_-18px_rgb(0_0_0/0.35),0_1px_2px_rgb(0_0_0/0.06)]",
						"supports-[backdrop-filter]:bg-white/55 dark:supports-[backdrop-filter]:bg-[#1c1c1c]/55",
					)}
				>
					<nav
						aria-label="Primary"
						className="flex h-14 items-center gap-1.5 px-2 pl-3"
					>
						<a
							href="#top"
							className="mr-1 inline-flex shrink-0 items-center gap-2 rounded-full py-1 pr-2 font-semibold text-[15px] text-foreground tracking-[-0.01em]"
						>
							<Image
								src="/brand/ktab-icon-48.png"
								alt=""
								unoptimized
								width={22}
								height={22}
								className="size-[22px] rounded-[6px]"
							/>
							kTab
						</a>

						<ul className="hidden items-center gap-0.5 md:flex">
							{SECTIONS.map(({ id, label }) => {
								const isActive = active === id;
								return (
									<li key={id}>
										<a
											href={`#${id}`}
											aria-current={isActive ? "true" : undefined}
											className={cn(
												"inline-flex h-9 items-center rounded-full px-3.5 font-medium text-[13.5px]",
												"transition-[background-color,color] duration-150 ease-out",
												isActive
													? "bg-foreground/[0.08] text-foreground"
													: "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
											)}
										>
											{label}
										</a>
									</li>
								);
							})}
						</ul>

						<div className="ml-auto flex items-center gap-1.5">
							<ThemeControl />
							<a
								href="#download"
								className={cn(
									"hidden h-9 items-center rounded-full bg-foreground px-4 font-medium text-[13px] text-background sm:inline-flex",
									"transition-[background-color,transform] duration-150 ease-out hover:bg-foreground/90 active:scale-[0.96]",
								)}
							>
								Get kTab
							</a>
							<button
								ref={menuButtonRef}
								type="button"
								aria-expanded={open}
								aria-controls={open ? "mobile-nav" : undefined}
								aria-label={open ? "Close menu" : "Open menu"}
								onClick={() => (open ? closeMenu() : setOpen(true))}
								className="inline-flex size-9 items-center justify-center rounded-full text-foreground transition-colors duration-150 hover:bg-foreground/[0.06] active:scale-[0.96] md:hidden"
							>
								<AnimatedMenuIcon open={open} />
							</button>
						</div>
					</nav>
				</LiquidGlass>

				<MobilePanel
					open={open}
					onNavigate={() => setOpen(false)}
					ref={panelRef}
				/>
			</div>
		</header>
	);
}

function AnimatedMenuIcon({ open }: { open: boolean }) {
	const reduce = useReducedMotion();
	const Icon = open ? X : Menu;
	return (
		<motion.span
			key={open ? "close" : "open"}
			initial={
				reduce ? false : { opacity: 0, scale: 0.25, filter: "blur(4px)" }
			}
			animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
			transition={{ type: "spring", duration: 0.3, bounce: 0 }}
			className="inline-flex"
			aria-hidden
		>
			<Icon className="size-[18px]" strokeWidth={1.75} />
		</motion.span>
	);
}

function MobilePanel({
	open,
	onNavigate,
	ref,
}: {
	open: boolean;
	onNavigate: () => void;
	ref: React.RefObject<HTMLDivElement | null>;
}) {
	return (
		<AnimatePresence initial={false}>
			{open ? (
				<motion.div
					id="mobile-nav"
					ref={ref}
					initial={{
						opacity: 0,
						y: -6,
						filter: "blur(4px)",
						transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
					}}
					animate={{
						opacity: 1,
						y: 0,
						filter: "blur(0px)",
						transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
					}}
					exit={{
						opacity: 0,
						y: -6,
						filter: "blur(4px)",
						transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] },
					}}
					className={cn(
						"overflow-hidden p-2 md:hidden",
						ktabShape("section"),
						glassVariantStyles["liquid-menu"],
						"bg-white/90 dark:bg-[#1e1e1e]/92",
						"shadow-panel ring-1 ring-black/[0.06] dark:ring-white/[0.08]",
					)}
				>
					<ul className="flex flex-col">
						{SECTIONS.map(({ id, label }) => (
							<li key={id}>
								<a
									href={`#${id}`}
									onClick={onNavigate}
									className="flex h-11 items-center rounded-[var(--shape-control)] px-3 font-medium text-foreground text-sm transition-colors duration-150 hover:bg-foreground/[0.05]"
								>
									{label}
								</a>
							</li>
						))}
					</ul>
					{/* biome-ignore lint/a11y/useValidAnchor: real in-page navigation; the click only closes the menu */}
					<a
						href="#download"
						onClick={onNavigate}
						className="mt-1 flex h-11 items-center justify-center rounded-full bg-foreground font-medium text-background text-sm active:scale-[0.98]"
					>
						Get kTab
					</a>
				</motion.div>
			) : null}
		</AnimatePresence>
	);
}

function ThemeControl() {
	const { theme, setTheme } = useTheme();
	const [mounted, setMounted] = useState(false);

	useEffect(() => setMounted(true), []);

	return (
		<fieldset className="m-0 flex min-w-0 items-center gap-0.5 rounded-full border-0 bg-foreground/[0.05] p-0.5 ring-1 ring-foreground/[0.06]">
			<legend className="sr-only">Theme</legend>
			{THEME_OPTIONS.map(({ id, label, Icon }) => {
				const isActive = mounted && theme === id;
				return (
					<button
						key={id}
						type="button"
						aria-pressed={isActive}
						aria-label={label}
						title={label}
						onClick={() => setTheme(id)}
						className={cn(
							"relative inline-flex size-8 items-center justify-center rounded-full",
							"transition-[color] duration-150 ease-out active:scale-[0.94]",
							isActive
								? "text-foreground"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						{isActive ? (
							<motion.span
								layoutId="theme-indicator"
								className="absolute inset-0 rounded-full bg-background shadow-control"
								transition={{
									type: "spring",
									stiffness: 520,
									damping: 38,
									mass: 0.6,
								}}
							/>
						) : null}
						<Icon
							className="relative size-[15px]"
							strokeWidth={1.75}
							aria-hidden
						/>
					</button>
				);
			})}
		</fieldset>
	);
}
