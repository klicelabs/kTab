import { cn } from "@ktab/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import {
	GITHUB_ISSUES_URL,
	GITHUB_ORG_URL,
	GITHUB_RELEASES_URL,
	GITHUB_URL,
} from "@/lib/install";
import { GithubMark } from "./github-mark";

interface FooterLink {
	label: string;
	href: string;
	external?: boolean;
	tag?: string;
}

const COLUMNS: { title: string; links: FooterLink[] }[] = [
	{
		title: "Product",
		links: [
			{ label: "Overview", href: "#top" },
			{ label: "Features", href: "#features" },
			{ label: "Customize", href: "#customize" },
			{ label: "Download", href: "#download" },
		],
	},
	{
		title: "Browsers",
		links: [
			{ label: "Chrome", href: "#download", tag: "Soon" },
			{ label: "Firefox", href: "#download", tag: "Soon" },
			{ label: "Safari", href: "#download", tag: "Soon" },
			{ label: "Edge", href: "#download", tag: "Soon" },
		],
	},
	{
		title: "Resources",
		links: [
			{ label: "Repository", href: GITHUB_URL, external: true },
			{ label: "Issues", href: GITHUB_ISSUES_URL, external: true },
			{ label: "Releases", href: GITHUB_RELEASES_URL, external: true },
		],
	},
	{
		title: "Company",
		links: [
			{ label: "klicelabs", href: GITHUB_ORG_URL, external: true },
			{ label: "Privacy", href: "/privacy" },
			{ label: "Terms", href: "/terms" },
		],
	},
];

const linkClass =
	"inline-flex items-center gap-2 rounded-sm text-[13px] text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground";

export function SiteFooter() {
	return (
		<footer className="border-foreground/[0.06] border-t dark:border-white/[0.08]">
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)] pt-16 pb-10 sm:pt-20">
				<div className="grid gap-12 md:grid-cols-2 lg:grid-cols-[1.6fr_repeat(4,minmax(0,1fr))] lg:gap-8">
					<div className="max-w-[20rem]">
						<a
							href="#top"
							className="inline-flex items-center gap-2 font-semibold text-[15px] tracking-[-0.01em]"
						>
							<Image
								src="/brand/ktab-icon-48.png"
								alt=""
								unoptimized
								width={24}
								height={24}
								className="size-6 rounded-[7px]"
							/>
							kTab
						</a>
						<p className="mt-4 text-pretty text-[13px] text-muted-foreground leading-[1.6]">
							A calm, personal dashboard for every new tab. Real screenshots,
							nested folders, and complete control — local-first, with no
							account.
						</p>
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							className={cn(linkClass, "mt-5")}
						>
							<GithubMark className="size-4" />
							klicelabs/kTab
						</a>
					</div>

					{COLUMNS.map((column) => (
						<nav key={column.title} aria-label={column.title}>
							<h2 className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.14em]">
								{column.title}
							</h2>
							<ul className="mt-4 flex flex-col gap-2.5">
								{column.links.map((link) => (
									<li key={link.label}>
										{link.external ? (
											<a
												href={link.href}
												target="_blank"
												rel="noreferrer"
												className={linkClass}
											>
												{link.label}
											</a>
										) : link.href.startsWith("#") ? (
											<a href={link.href} className={linkClass}>
												{link.label}
												{link.tag ? <Tag>{link.tag}</Tag> : null}
											</a>
										) : link.href === "/privacy" || link.href === "/terms" ? (
											<Link href={link.href} className={linkClass}>
												{link.label}
											</Link>
										) : (
											<a href={link.href} className={linkClass}>
												{link.label}
											</a>
										)}
									</li>
								))}
							</ul>
						</nav>
					))}
				</div>

				<div aria-hidden className="landing-hairline mt-14" />

				<div className="mt-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
					<div className="flex items-center gap-2.5">
						<Image
							src="/brand/ktab-icon-48.png"
							alt=""
							width={18}
							height={18}
							className="size-[18px] rounded-[5px]"
						/>
						<span className="font-medium text-[12.5px] text-foreground">
							kTab
						</span>
						<span aria-hidden className="text-foreground/20">
							/
						</span>
						<p className="text-[12px] text-muted-foreground">
							© 2026 klicelabs. All rights reserved.
						</p>
					</div>
					<nav
						aria-label="Legal"
						className="flex items-center gap-5 text-[12px] text-muted-foreground"
					>
						<Link
							href="/privacy"
							className="rounded-sm transition-colors duration-150 hover:text-foreground"
						>
							Privacy
						</Link>
						<Link
							href="/terms"
							className="rounded-sm transition-colors duration-150 hover:text-foreground"
						>
							Terms
						</Link>
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							aria-label="kTab on GitHub"
							className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground"
						>
							<GithubMark className="size-4" />
						</a>
					</nav>
				</div>
			</div>
		</footer>
	);
}

function Tag({ children }: { children: React.ReactNode }) {
	return (
		<span className="rounded-full bg-foreground/[0.05] px-1.5 py-0.5 font-medium text-[9.5px] text-muted-foreground uppercase tracking-[0.06em] ring-1 ring-foreground/[0.06]">
			{children}
		</span>
	);
}
