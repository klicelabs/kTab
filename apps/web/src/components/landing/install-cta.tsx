"use client";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@ktab/ui/components/dropdown-menu";
import { cn } from "@ktab/ui/lib/utils";
import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import {
	BROWSER_NAMES,
	BROWSER_ORDER,
	type BrowserId,
	type ResolvedBrowser,
	resolveBrowser,
	writeBrowserOverride,
} from "@/lib/browser";
import { installCtaNote, resolveInstallCta } from "@/lib/install";

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

type Tone = "photo" | "surface";

/**
 * The primary install action plus its manual browser selector.
 *
 * Detection runs in an effect (never during render) so server and first
 * client paint agree. The label is derived from `resolveInstallCta`: it only
 * claims "Add to Chrome" when a real store URL exists, and otherwise says
 * "Coming soon" and points at the repository.
 */
export function InstallCta({
	tone = "surface",
	className,
}: {
	tone?: Tone;
	className?: string;
}) {
	const [resolved, setResolved] = useState<ResolvedBrowser | null>(null);

	useEffect(() => {
		setResolved(resolveBrowser());
	}, []);

	const browser: BrowserId = resolved?.selected ?? "other";
	const cta = resolveInstallCta(browser, { mobile: resolved?.mobile ?? false });
	const note = installCtaNote(cta);
	const onPhoto = tone === "photo";

	function choose(next: BrowserId | null) {
		writeBrowserOverride(
			typeof sessionStorage === "undefined" ? null : sessionStorage,
			next,
		);
		setResolved(resolveBrowser());
	}

	return (
		<div className={cn("flex flex-col items-center gap-3", className)}>
			<div className="flex flex-wrap items-center justify-center gap-2.5">
				<a
					href={cta.href}
					target="_blank"
					rel="noreferrer"
					data-availability={cta.availability}
					className={cn(
						"group/cta inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 font-medium text-[15px]",
						"transition-[background-color,color,transform,box-shadow] duration-150 ease-out",
						"active:scale-[0.96] enabled:active:scale-[0.96]",
						onPhoto
							? "bg-white text-black shadow-[0_10px_30px_-10px_rgb(0_0_0/0.55)] hover:bg-white/92"
							: "bg-foreground text-background shadow-floating hover:bg-foreground/90",
					)}
				>
					<span className="relative inline-flex min-w-[9.5rem] justify-center overflow-hidden">
						<AnimatePresence initial={false} mode="popLayout">
							<motion.span
								key={cta.label}
								initial={{
									opacity: 0,
									y: 6,
									filter: "blur(4px)",
									transition: { duration: 0.3, ease: EASE_OUT },
								}}
								animate={{
									opacity: 1,
									y: 0,
									filter: "blur(0px)",
									transition: { duration: 0.3, ease: EASE_OUT },
								}}
								exit={{
									opacity: 0,
									y: -6,
									filter: "blur(4px)",
									transition: { duration: 0.15, ease: EASE_OUT },
								}}
							>
								{cta.label}
							</motion.span>
						</AnimatePresence>
					</span>
				</a>

				<DropdownMenu>
					<DropdownMenuTrigger
						aria-label={`Browser: ${BROWSER_NAMES[browser]}. Choose a different browser`}
						className={cn(
							"group/select inline-flex h-12 items-center gap-1.5 rounded-full px-4 font-medium text-sm",
							"transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96]",
							"data-[popup-open]:bg-foreground/[0.08]",
							onPhoto
								? "bg-white/12 text-white ring-1 ring-white/20 backdrop-blur-md hover:bg-white/18"
								: "bg-foreground/[0.05] text-foreground ring-1 ring-foreground/10 hover:bg-foreground/[0.08]",
						)}
					>
						{BROWSER_NAMES[browser]}
						<ChevronDown
							aria-hidden
							className="size-3.5 transition-transform duration-150 ease-out group-data-[popup-open]/select:rotate-180"
						/>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-52">
						{BROWSER_ORDER.map((id) => (
							<DropdownMenuItem
								key={id}
								onClick={() => choose(id)}
								className="flex items-center justify-between gap-6 px-3 py-2 text-sm"
							>
								<span className="inline-flex items-center gap-2">
									{BROWSER_NAMES[id]}
									{id === resolved?.detected ? (
										<span className="text-[11px] text-muted-foreground">
											detected
										</span>
									) : null}
								</span>
								{id === browser ? (
									<Check aria-hidden className="size-3.5" />
								) : null}
							</DropdownMenuItem>
						))}
						{resolved?.overridden ? (
							<>
								<DropdownMenuSeparator />
								<DropdownMenuItem
									onClick={() => choose(null)}
									className="px-3 py-2 text-sm"
								>
									Detect automatically
								</DropdownMenuItem>
							</>
						) : null}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			<p
				className={cn(
					"text-xs tracking-[0.01em]",
					onPhoto ? "ink-on-photo-muted" : "text-muted-foreground",
				)}
				aria-live="polite"
			>
				{note}
			</p>
		</div>
	);
}
