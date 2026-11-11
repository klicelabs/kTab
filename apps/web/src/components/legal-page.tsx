import Link from "next/link";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/landing/site-footer";

/**
 * A quiet reading shell for the two legal pages. It shares the landing
 * page's tokens and measure so the documents feel like the same product,
 * without shipping the marketing chrome.
 */
export function LegalPage({
	title,
	intro,
	updated,
	children,
}: {
	title: string;
	intro: string;
	updated: string;
	children: ReactNode;
}) {
	return (
		<>
			<main
				id="main"
				className="mx-auto w-full max-w-[46rem] px-[var(--landing-gutter)] pt-16 pb-24 sm:pt-24"
			>
				<Link
					href="/"
					className="inline-flex items-center gap-1.5 rounded-full font-medium text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
				>
					<span aria-hidden>←</span> Back to kTab
				</Link>

				<h1 className="mt-8 text-balance font-semibold text-[clamp(2rem,4vw,2.8rem)] leading-[1.08] tracking-[-0.03em]">
					{title}
				</h1>
				<p className="mt-4 max-w-[38rem] text-pretty text-[15px] text-muted-foreground leading-[1.65]">
					{intro}
				</p>
				<p className="mt-3 text-[12px] text-muted-foreground/80 uppercase tracking-[0.12em]">
					Last updated {updated}
				</p>

				<div className="mt-12 flex flex-col gap-10">{children}</div>
			</main>

			<SiteFooter />
		</>
	);
}

export function LegalSection({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-[17px] tracking-[-0.015em]">{title}</h2>
			<div className="flex flex-col gap-3 text-[14px] text-muted-foreground leading-[1.7]">
				{children}
			</div>
		</section>
	);
}
