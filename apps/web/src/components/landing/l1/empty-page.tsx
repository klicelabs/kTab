import { ArrowUpRight } from "lucide-react";

import { GITHUB_URL } from "@/lib/install";
import { SectionWash } from "./section-wash";

/**
 * The honest empty state shared by Blog and What's new. It states what the
 * page will hold and when it opens; it never invents posts or entries.
 */
export function LandingEmptyPage({
	title,
	description,
	emptyTitle,
}: {
	title: string;
	description: string;
	emptyTitle: string;
}) {
	return (
		<section className="landing-section landing-tile-light relative isolate overflow-hidden">
			<SectionWash variant="soft" />
			<div className="container">
				<div className="mx-auto max-w-3xl">
					<h1 className="landing-title">{title}</h1>
					<p className="landing-body-copy mt-[var(--landing-space-md)] max-w-[58ch]">
						{description}
					</p>

					<div className="mt-[var(--landing-headline-air)] flex flex-col gap-[var(--landing-space-sm)] border-border/70 border-t pt-[var(--landing-space-lg)]">
						<span className="landing-utility-copy font-medium text-muted-foreground">
							Coming soon
						</span>
						<p className="landing-card-title max-w-[40ch] text-foreground">
							{emptyTitle}
						</p>
						<p className="landing-body-copy max-w-[52ch]">
							Until then, the public repository is where each change lands.
						</p>
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							className="landing-cta mt-[var(--landing-space-2xs)]"
						>
							Follow on GitHub <ArrowUpRight aria-hidden className="size-4" />
						</a>
					</div>
				</div>
			</div>
		</section>
	);
}
