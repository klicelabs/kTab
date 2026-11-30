import type { ReactNode } from "react";

/**
 * The reading layout shared by Privacy and Terms. The copy stays with each
 * page; this component owns the L1 typography and measure inside the frame.
 */
export function LegalArticle({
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
		<article className="py-24 lg:py-32">
			<div className="container">
				<div className="mx-auto max-w-3xl">
					<h1 className="text-balance font-semibold text-3xl tracking-tight md:text-4xl lg:text-5xl">
						{title}
					</h1>
					<p className="mt-5 max-w-[52ch] text-pretty text-muted-foreground text-sm leading-6 sm:text-base sm:leading-7">
						{intro}
					</p>
					<p className="mt-4 text-muted-foreground text-xs uppercase tracking-[0.12em]">
						Last updated {updated}
					</p>

					<div className="mt-12 flex flex-col gap-10 border-border border-t pt-10">
						{children}
					</div>
				</div>
			</div>
		</article>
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
			<h2 className="font-semibold text-lg tracking-tight">{title}</h2>
			<div className="flex flex-col gap-3 text-muted-foreground text-sm leading-7 sm:text-base">
				{children}
			</div>
		</section>
	);
}
