import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import {
	ChevronRight,
	CloudOff,
	EyeOff,
	Folder,
	HardDrive,
	Lock,
	Search,
} from "lucide-react";
import Image from "next/image";
import type { CSSProperties } from "react";
import { SectionHeading } from "./section-heading";
import { demoHue, siteIconUrl } from "./showcase-data";

const cardSurface = cn(
	"relative overflow-hidden bg-card p-6 sm:p-7",
	ktabShape("section"),
	"ring-1 ring-foreground/[0.06] dark:ring-white/[0.08]",
	"shadow-[0_18px_50px_-28px_rgb(0_0_0/0.35)]",
	"transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5",
);

export function Features() {
	return (
		<section
			id="features"
			aria-labelledby="features-title"
			className="scroll-mt-24 py-[var(--landing-section-gap)]"
		>
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)]">
				<SectionHeading
					id="features-title"
					eyebrow="What it does"
					title="Small surface. Considered everywhere."
					description="Three behaviours carry most of the product: folders that hold their shape, cards that look like the pages they open, and search that never leaves your device."
				/>

				<div className="mt-12 grid gap-4 md:grid-cols-2 lg:mt-14 lg:grid-cols-3 lg:gap-5">
					{/* Nested folders */}
					<article className={cardSurface}>
						<div className="flex h-40 flex-col justify-between overflow-hidden rounded-[var(--shape-card)] bg-foreground/[0.03] p-4 ring-1 ring-foreground/[0.04]">
							<div className="flex flex-wrap items-center gap-1 font-medium text-[11.5px] text-muted-foreground">
								<span className="inline-flex items-center gap-1.5 rounded-full bg-background/70 px-2.5 py-1 ring-1 ring-foreground/[0.06]">
									<Folder aria-hidden className="size-3" /> Work
								</span>
								<ChevronRight aria-hidden className="size-3 opacity-50" />
								<span className="inline-flex items-center gap-1.5 rounded-full bg-background/70 px-2.5 py-1 ring-1 ring-foreground/[0.06]">
									<Folder aria-hidden className="size-3" /> Client
								</span>
								<ChevronRight aria-hidden className="size-3 opacity-50" />
								<span className="inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.06] px-2.5 py-1 text-foreground">
									<Folder aria-hidden className="size-3" /> Q4
								</span>
							</div>
							<div className="grid grid-cols-3 gap-2">
								{["figma.com", "notion.so", "linear.app"].map((domain) => (
									<div
										key={domain}
										className={cn(
											"flex aspect-[4/3] items-center justify-center",
											ktabShape("thumbnail"),
											"bg-background/60 ring-1 ring-foreground/[0.05]",
										)}
									>
										<Image
											src={siteIconUrl(domain)}
											alt=""
											unoptimized
											width={24}
											height={24}
											className="size-6 rounded-[6px]"
										/>
									</div>
								))}
							</div>
						</div>
						<h3 className="mt-6 font-semibold text-[17px] tracking-[-0.015em]">
							Folders that nest without a maze
						</h3>
						<p className="mt-2 text-pretty text-[13.5px] text-muted-foreground leading-[1.6]">
							Group sites the way the work branches. A folder opens in place,
							its parents stay one click away, and no card is ever lost in the
							depth.
						</p>
					</article>

					{/* Real screenshots */}
					<article className={cardSurface}>
						<div className="flex h-40 items-end justify-center gap-3 overflow-hidden rounded-[var(--shape-card)] bg-foreground/[0.03] px-4 pt-4 ring-1 ring-foreground/[0.04]">
							{["github.com", "readwise.io"].map((domain, index) => (
								<div
									key={domain}
									className={cn(
										"relative flex w-[42%] flex-col overflow-hidden",
										ktabShape("thumbnail"),
										"bg-card ring-1 ring-foreground/[0.06]",
										index === 0 ? "translate-y-3" : "translate-y-6",
									)}
								>
									<span
										aria-hidden
										className="demo-face absolute inset-0"
										style={{ "--demo-hue": demoHue(domain) } as CSSProperties}
									/>
									<span className="relative flex aspect-[4/3] items-center justify-center">
										<Image
											src={siteIconUrl(domain)}
											alt=""
											unoptimized
											width={32}
											height={32}
											className="size-8 rounded-[8px] shadow-[0_6px_14px_-6px_rgb(0_0_0/0.6)]"
										/>
									</span>
									<span className="relative flex items-center justify-between gap-1 px-2 py-1.5">
										<span className="h-1.5 w-8 rounded-full bg-white/60" />
										<span className="h-1.5 w-3 rounded-full bg-white/30" />
									</span>
								</div>
							))}
						</div>
						<h3 className="mt-6 font-semibold text-[17px] tracking-[-0.015em]">
							Cards that look like the page
						</h3>
						<p className="mt-2 text-pretty text-[13.5px] text-muted-foreground leading-[1.6]">
							kTab captures a real screenshot once a page settles, and falls
							back to the site&apos;s own icon when a capture is not possible.
							Recognition at a glance, never a grey placeholder.
						</p>
					</article>

					{/* Local search */}
					<article className={cn(cardSurface, "md:col-span-2 lg:col-span-1")}>
						<div className="flex h-40 flex-col justify-center gap-2 overflow-hidden rounded-[var(--shape-card)] bg-foreground/[0.03] p-4 ring-1 ring-foreground/[0.04]">
							<div className="flex items-center gap-2 rounded-full bg-background/80 px-3 py-2 ring-1 ring-foreground/[0.07]">
								<Search
									aria-hidden
									className="size-3.5 text-muted-foreground"
								/>
								<span className="text-[12px] text-foreground/80">
									quarterly report
								</span>
								<span className="ml-auto h-3.5 w-px bg-foreground/20" />
							</div>
							{[
								{ title: "Q4 planning — Notion", domain: "notion.so" },
								{ title: "Report draft — Figma", domain: "figma.com" },
							].map((result) => (
								<div
									key={result.title}
									className="flex items-center gap-2 rounded-[var(--shape-thumb)] px-2 py-1.5"
								>
									<Image
										src={siteIconUrl(result.domain)}
										alt=""
										unoptimized
										width={16}
										height={16}
										className="size-4 rounded-[4px]"
									/>
									<span className="truncate text-[11.5px] text-foreground/75">
										{result.title}
									</span>
								</div>
							))}
						</div>
						<h3 className="mt-6 font-semibold text-[17px] tracking-[-0.015em]">
							Search indexed on your device
						</h3>
						<p className="mt-2 text-pretty text-[13.5px] text-muted-foreground leading-[1.6]">
							Titles, URLs and folder paths are indexed locally once per library
							change. Results arrive before a network request could leave —
							because none is made.
						</p>
					</article>
				</div>
			</div>
		</section>
	);
}

const PRIVACY_POINTS = [
	{
		Icon: HardDrive,
		title: "Stored on your device",
		body: "Cards, folders and screenshots live in your browser's local storage and IndexedDB. There is no kTab server holding your library.",
	},
	{
		Icon: Lock,
		title: "No account, ever",
		body: "The dashboard works fully signed-out. There is no kTab account to create, and no sign-in wall in front of your own bookmarks.",
	},
	{
		Icon: CloudOff,
		title: "One honest network call",
		body: "Wallpaper search sends only your query to a Pexels proxy; photo bytes load directly from Pexels. Nothing else leaves the browser.",
	},
	{
		Icon: EyeOff,
		title: "No ads, no resale",
		body: "No sponsored cards, no attention auctions, no data resale. Your library is not a product surface.",
	},
] as const;

export function PrivacySection() {
	return (
		<section
			id="privacy"
			aria-labelledby="privacy-title"
			className="scroll-mt-24 py-[var(--landing-section-gap)]"
		>
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)]">
				<div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
					<div className="lg:sticky lg:top-28 lg:self-start">
						<SectionHeading
							id="privacy-title"
							align="start"
							eyebrow="Privacy"
							title="Nothing to hand over."
							description="Privacy here is architectural, not a promise in a policy. The dashboard is local-first because there is nowhere else for it to live."
						/>
						<div className="mt-8 hidden items-center gap-2.5 rounded-full bg-foreground/[0.04] px-4 py-2 text-[12px] text-muted-foreground ring-1 ring-foreground/[0.06] lg:inline-flex">
							<Lock aria-hidden className="size-3.5" />
							Local-first by design, from the first commit
						</div>
					</div>

					<ul className="flex flex-col divide-y divide-foreground/[0.06] dark:divide-white/[0.08]">
						{PRIVACY_POINTS.map(({ Icon, title, body }) => (
							<li key={title} className="flex gap-4 py-5 first:pt-0 last:pb-0">
								<span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--shape-thumb)] bg-foreground/[0.05] ring-1 ring-foreground/[0.06]">
									<Icon
										aria-hidden
										className="size-[17px]"
										strokeWidth={1.75}
									/>
								</span>
								<div>
									<h3 className="font-semibold text-[14.5px] tracking-[-0.01em]">
										{title}
									</h3>
									<p className="mt-1 max-w-[34rem] text-pretty text-[13.5px] text-muted-foreground leading-[1.6]">
										{body}
									</p>
								</div>
							</li>
						))}
					</ul>
				</div>
			</div>
		</section>
	);
}
