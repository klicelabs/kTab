import type { ReactNode } from "react";

import { SectionWash } from "./section-wash";

/** The reading layout shared by Privacy and Terms, on the same type ladder as
 *  the landing. The copy stays with each page. */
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
		<article className="landing-section landing-tile-light relative isolate overflow-hidden">
			<SectionWash variant="soft" />
			<div className="container">
				<div className="mx-auto max-w-3xl">
					<h1 className="landing-title">{title}</h1>
					<p className="landing-body-copy mt-5 max-w-[58ch]">{intro}</p>
					<p className="landing-utility-copy mt-4 text-muted-foreground">
						Last updated {updated}
					</p>

					<div className="mt-12 flex flex-col gap-10 border-border/70 border-t pt-10">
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
			<h2 className="landing-card-title text-foreground">{title}</h2>
			<div className="landing-body-copy flex flex-col gap-3">{children}</div>
		</section>
	);
}
