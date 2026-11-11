import { cn } from "@ktab/ui/lib/utils";
import { ArrowUpRight, Star } from "lucide-react";
import { GITHUB_URL } from "@/lib/install";
import { GithubMark } from "./github-mark";

interface RepoMetrics {
	stars: number;
	forks: number;
}

/**
 * Official repository metrics. Fetched server-side and cached for an hour.
 * Numbers render only when they are non-zero — a freshly opened repository
 * says so in words instead of parading a zero. Nothing here is ever
 * estimated or filled in.
 */
async function getRepoMetrics(): Promise<RepoMetrics | null> {
	try {
		const response = await fetch(
			"https://api.github.com/repos/klicelabs/kTab",
			{
				headers: { accept: "application/vnd.github+json" },
				next: { revalidate: 3600 },
			},
		);
		if (!response.ok) return null;
		const data = (await response.json()) as {
			stargazers_count?: number;
			forks_count?: number;
		};
		return {
			stars:
				typeof data.stargazers_count === "number" ? data.stargazers_count : 0,
			forks: typeof data.forks_count === "number" ? data.forks_count : 0,
		};
	} catch {
		return null;
	}
}

export async function SocialProof() {
	const metrics = await getRepoMetrics();
	const showNumbers =
		metrics !== null && (metrics.stars > 0 || metrics.forks > 0);

	return (
		<section
			aria-labelledby="open-title"
			className="py-[calc(var(--landing-section-gap)*0.7)]"
		>
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)]">
				<div className="flex flex-col items-center gap-5 text-center">
					<span className="inline-flex size-11 items-center justify-center rounded-[var(--shape-thumb)] bg-foreground/[0.05] ring-1 ring-foreground/[0.07]">
						<GithubMark className="size-5" />
					</span>

					<h2
						id="open-title"
						className="max-w-[30rem] text-balance font-semibold text-[clamp(1.6rem,2.6vw,2.15rem)] leading-[1.12] tracking-[-0.025em]"
					>
						Built in the open, from the first commit.
					</h2>

					<p className="max-w-[34rem] text-pretty text-[14px] text-muted-foreground leading-[1.6]">
						kTab is developed in public. Until the store listings open, the
						repository is the release channel — every commit, issue and design
						decision in the open.
					</p>

					{showNumbers ? (
						<dl className="mt-1 flex items-center gap-8">
							<div className="flex items-center gap-2">
								<Star aria-hidden className="size-3.5 text-muted-foreground" />
								<dt className="sr-only">GitHub stars</dt>
								<dd className="font-medium text-[13px] tabular-nums">
									{metrics.stars.toLocaleString("en-US")}
								</dd>
							</div>
							<div className="flex items-center gap-2">
								<GithubMark className="size-3.5 text-muted-foreground" />
								<dt className="sr-only">GitHub forks</dt>
								<dd className="font-medium text-[13px] tabular-nums">
									{metrics.forks.toLocaleString("en-US")}
								</dd>
							</div>
						</dl>
					) : null}

					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className={cn(
							"group mt-1 inline-flex h-10 items-center gap-1.5 rounded-full px-4 font-medium text-[13px]",
							"bg-foreground/[0.05] text-foreground ring-1 ring-foreground/[0.08]",
							"transition-[background-color,transform] duration-150 ease-out hover:bg-foreground/[0.08] active:scale-[0.96]",
						)}
					>
						View the repository
						<ArrowUpRight
							aria-hidden
							className="size-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
						/>
					</a>
				</div>
			</div>
		</section>
	);
}
