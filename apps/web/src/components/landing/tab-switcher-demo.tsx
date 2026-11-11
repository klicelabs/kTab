"use client";

import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { ArrowRight, CornerDownLeft } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { siteIconUrl } from "./showcase-data";

interface DemoTab {
	readonly id: string;
	readonly title: string;
	readonly domain: string;
	/** Local artwork for a tab that is not a website. */
	readonly icon?: string;
}

const TABS: readonly DemoTab[] = [
	{
		id: "dashboard",
		title: "New Tab — kTab",
		domain: "klicelabs.com",
		icon: "/brand/ktab-icon-48.png",
	},
	{ id: "figma", title: "Figma — Design systems", domain: "figma.com" },
	{ id: "github", title: "GitHub — klicelabs/kTab", domain: "github.com" },
	{ id: "linear", title: "Linear — Roadmap", domain: "linear.app" },
	{ id: "notion", title: "Notion — Reading list", domain: "notion.so" },
] as const;

/**
 * The Alt+Q tab switcher, simulated with the real interaction contract:
 * opens on the shortcut (or the button), arrow keys move through the tabs,
 * Enter switches, Escape closes and returns focus to the trigger.
 *
 * The list is a set of native buttons with roving tabindex rather than a
 * listbox: every item is directly operable, the current tab is exposed with
 * `aria-current`, and no ARIA state has to be re-implemented by hand.
 *
 * The shortcut only responds while this demo is on screen, so it never
 * steals the keys from the rest of the page.
 */
export function TabSwitcherDemo() {
	const [open, setOpen] = useState(false);
	const [currentTab, setCurrentTab] = useState(0);
	const [focusIndex, setFocusIndex] = useState(0);
	const [announcement, setAnnouncement] = useState("");
	const [inView, setInView] = useState(false);

	const sectionRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

	useEffect(() => {
		const node = sectionRef.current;
		if (!node) return;
		const observer = new IntersectionObserver(
			([entry]) => setInView(entry?.isIntersecting ?? false),
			{ threshold: 0.35 },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, []);

	// Alt+Q toggles the switcher, but never while the visitor is typing.
	useEffect(() => {
		if (!inView) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (!event.altKey || event.code !== "KeyQ") return;
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				(target.isContentEditable ||
					target.tagName === "INPUT" ||
					target.tagName === "TEXTAREA" ||
					target.tagName === "SELECT")
			) {
				return;
			}
			event.preventDefault();
			setOpen((previous) => !previous);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [inView]);

	const close = useCallback(() => {
		setOpen(false);
		triggerRef.current?.focus();
	}, []);

	// On open: focus the tab that is currently active. Escape closes.
	useEffect(() => {
		if (!open) return;
		setFocusIndex(currentTab);
		itemRefs.current[currentTab]?.focus();
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				close();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [close, currentTab, open]);

	const select = useCallback((index: number) => {
		setCurrentTab(index);
		setAnnouncement(`Switched to ${TABS[index]?.title ?? "tab"}`);
		setOpen(false);
		triggerRef.current?.focus();
	}, []);

	function moveFocus(nextIndex: number) {
		const clamped = (nextIndex + TABS.length) % TABS.length;
		setFocusIndex(clamped);
		itemRefs.current[clamped]?.focus();
	}

	return (
		<div
			ref={sectionRef}
			className={cn(
				"overflow-hidden bg-card",
				ktabShape("panel"),
				"shadow-panel ring-1 ring-foreground/[0.06] dark:ring-white/[0.08]",
			)}
		>
			<div className="flex items-center justify-between gap-3 border-foreground/[0.06] border-b px-4 py-3 dark:border-white/[0.08]">
				<p className="flex items-center gap-2 font-medium text-[12.5px] text-muted-foreground">
					<span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />
					{TABS.length} tabs open
				</p>
				<p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
					<kbd className="rounded-[5px] bg-foreground/[0.06] px-1.5 py-0.5 font-sans text-[10.5px] text-foreground/70 ring-1 ring-foreground/10">
						Alt
					</kbd>
					<span aria-hidden>+</span>
					<kbd className="rounded-[5px] bg-foreground/[0.06] px-1.5 py-0.5 font-sans text-[10.5px] text-foreground/70 ring-1 ring-foreground/10">
						Q
					</kbd>
				</p>
			</div>

			<div className="relative min-h-[19rem]">
				<div className="flex min-h-[19rem] flex-col items-center justify-center gap-5 px-5 py-10 text-center">
					<div className="flex flex-col items-center gap-1.5">
						<p className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.16em]">
							Current tab
						</p>
						<p className="font-medium text-[15px] text-foreground">
							{TABS[currentTab]?.title}
						</p>
						<p className="text-[12px] text-muted-foreground">
							{TABS[currentTab]?.domain}
						</p>
					</div>

					<button
						ref={triggerRef}
						type="button"
						aria-haspopup="dialog"
						aria-expanded={open}
						onClick={() => setOpen(true)}
						className={cn(
							"inline-flex h-10 items-center gap-2 rounded-full bg-foreground px-5 font-medium text-[13px] text-background",
							"transition-[background-color,transform] duration-150 ease-out hover:bg-foreground/90 active:scale-[0.96]",
						)}
					>
						Open the switcher
						<ArrowRight aria-hidden className="size-3.5" />
					</button>

					<p className="max-w-[22rem] text-pretty text-[12px] text-muted-foreground leading-[1.55]">
						Hold <span className="font-medium text-foreground">Alt</span> and
						press <span className="font-medium text-foreground">Q</span> — the
						same shortcut the extension binds — then use the arrow keys.
					</p>
				</div>

				<AnimatePresence>
					{open ? (
						<motion.div
							key="switcher"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{
								opacity: 0,
								transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] },
							}}
							transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
							className="absolute inset-0 z-20 flex items-start justify-center bg-black/45 px-3 pt-5 backdrop-blur-[3px] sm:pt-8"
						>
							<motion.div
								initial={{
									opacity: 0,
									y: 8,
									scale: 0.985,
									filter: "blur(4px)",
								}}
								animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
								exit={{
									opacity: 0,
									y: -8,
									filter: "blur(4px)",
									transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] },
								}}
								transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
								className={cn(
									"w-[min(26rem,100%)] overflow-hidden bg-popover/88 p-1.5 backdrop-blur-xl",
									ktabShape("section"),
									"shadow-menu ring-1 ring-foreground/10",
								)}
							>
								<ul aria-label="Open tabs" className="flex flex-col gap-0.5">
									{TABS.map((tab, index) => {
										const active = index === currentTab;
										return (
											<li key={tab.id}>
												<button
													ref={(node) => {
														itemRefs.current[index] = node;
													}}
													type="button"
													tabIndex={index === focusIndex ? 0 : -1}
													aria-current={active ? "true" : undefined}
													onFocus={() => setFocusIndex(index)}
													onClick={() => select(index)}
													onKeyDown={(event) => {
														if (event.key === "ArrowDown") {
															event.preventDefault();
															moveFocus(focusIndex + 1);
														} else if (event.key === "ArrowUp") {
															event.preventDefault();
															moveFocus(focusIndex - 1);
														}
													}}
													className={cn(
														"flex w-full items-center gap-3 rounded-[var(--shape-control)] px-2.5 py-2 text-left",
														"transition-colors duration-100 ease-out",
														active
															? "bg-foreground/[0.09]"
															: "hover:bg-foreground/[0.05]",
													)}
												>
													<Image
														src={tab.icon ?? siteIconUrl(tab.domain)}
														alt=""
														width={20}
														height={20}
														unoptimized
														className="size-5 shrink-0 rounded-[5px]"
													/>
													<span className="flex min-w-0 flex-col">
														<span className="truncate font-medium text-[13px] text-foreground">
															{tab.title}
														</span>
														<span className="truncate text-[11px] text-muted-foreground">
															{tab.domain}
														</span>
													</span>
													{active ? (
														<span className="ml-auto shrink-0 rounded-full bg-foreground/[0.07] px-2 py-0.5 font-medium text-[10px] text-muted-foreground">
															current
														</span>
													) : null}
												</button>
											</li>
										);
									})}
								</ul>
								<p className="flex items-center justify-center gap-1.5 border-foreground/[0.06] border-t px-2 py-2 text-[10.5px] text-muted-foreground">
									<CornerDownLeft aria-hidden className="size-3" />
									to switch · Esc to close
								</p>
							</motion.div>
						</motion.div>
					) : null}
				</AnimatePresence>

				<p className="sr-only" role="status">
					{announcement}
				</p>
			</div>
		</div>
	);
}
