import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { GITHUB_URL } from "@/lib/install";

/** The L1 footer, closed by a large kTab wordmark instead of the template name. */
const navigation = [
	{ name: "Features", href: "/#feature-modern-teams" },
	{ name: "What's New", href: "/whats-new" },
	{ name: "Blog", href: "/blog" },
	{ name: "Pricing", href: "/#pricing" },
	{ name: "FAQ", href: "/#faq" },
] as const;

export function LandingFooter() {
	return (
		<footer className="flex flex-col items-center gap-14 pt-28 lg:pt-32">
			<div className="container space-y-3 text-center">
				<h2 className="text-2xl tracking-tight md:text-4xl lg:text-5xl">
					A better place to begin.
				</h2>
				<p className="mx-auto max-w-xl text-balance text-muted-foreground leading-snug">
					kTab is free, local and made for the tabs you open every day.
				</p>
				<div>
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className="mt-4 inline-flex h-10 items-center justify-center rounded-md bg-primary px-6 font-medium text-primary-foreground text-sm transition-opacity hover:opacity-90"
					>
						Get kTab
					</a>
				</div>
			</div>

			<nav
				aria-label="Footer"
				className="container flex flex-col items-center gap-4"
			>
				<ul className="flex flex-wrap items-center justify-center gap-6">
					{navigation.map((item) => (
						<li key={item.name}>
							<Link
								href={item.href}
								className="font-medium transition-opacity hover:opacity-75"
							>
								{item.name}
							</Link>
						</li>
					))}
					<li>
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							className="flex items-center gap-0.5 font-medium transition-opacity hover:opacity-75"
						>
							GitHub <ArrowUpRight className="size-4" />
						</a>
					</li>
				</ul>
				<ul className="flex flex-wrap items-center justify-center gap-6">
					<li>
						<Link
							href="/privacy"
							className="text-muted-foreground text-sm transition-opacity hover:opacity-75"
						>
							Privacy
						</Link>
					</li>
					<li>
						<Link
							href="/terms"
							className="text-muted-foreground text-sm transition-opacity hover:opacity-75"
						>
							Terms
						</Link>
					</li>
					<li className="text-muted-foreground text-sm">© 2026 klicelabs</li>
				</ul>
			</nav>

			<div className="mt-10 w-full text-primary md:mt-14 lg:mt-20">
				<p className="landing-wordmark w-full text-center">kTab</p>
			</div>
		</footer>
	);
}
