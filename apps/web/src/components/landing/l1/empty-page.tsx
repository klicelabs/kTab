import { ArrowUpRight } from "lucide-react";

import { GITHUB_URL } from "@/lib/install";

/**
 * The honest empty state shared by Blog and What's new. It states what the
 * page will hold and when it opens; it never invents posts or changelog
 * entries to fill the space.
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
		<section className="py-28 lg:py-32">
			<div className="container">
				<div className="mx-auto max-w-3xl">
					<div className="max-w-2xl">
						<h1 className="text-balance font-semibold text-3xl tracking-tight md:text-4xl lg:text-5xl">
							{title}
						</h1>
						<p className="mt-5 max-w-[52ch] text-balance text-muted-foreground text-sm leading-6 sm:text-base sm:leading-7 md:text-lg">
							{description}
						</p>
					</div>

					<div className="mt-16 rounded-2xl border border-border border-dashed bg-card/60 p-8 sm:p-10">
						<span className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 font-medium text-muted-foreground text-xs">
							<span aria-hidden className="size-1.5 rounded-full bg-primary" />
							Coming soon
						</span>
						<p className="mt-5 max-w-[40ch] font-medium text-xl tracking-tight sm:text-2xl">
							{emptyTitle}
						</p>
						<p className="mt-3 max-w-[52ch] text-muted-foreground text-sm leading-6">
							Until then, the public repository is where each change lands.
						</p>
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							className="mt-6 inline-flex h-9 items-center gap-1.5 rounded-full bg-foreground px-4 font-medium text-background text-sm transition-opacity hover:opacity-90"
						>
							Follow on GitHub <ArrowUpRight className="size-4" />
						</a>
					</div>
				</div>
			</div>
		</section>
	);
}
