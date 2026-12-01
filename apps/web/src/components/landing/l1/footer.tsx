import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { GITHUB_ISSUES_URL, GITHUB_URL } from "@/lib/install";

/**
 * The L1 footer: one centred row of destinations, the legal line under it,
 * then the giant neutral wordmark clipped by the frame's bottom edge. The
 * wordmark is decorative; the links carry the navigation.
 */
type FooterItem =
	| {
			name: string;
			href: "/#feature-modern-teams" | "/pricing" | "/faq";
			external?: false;
	  }
	| {
			name: string;
			href: string;
			external: true;
			arrow?: boolean;
	  };

const navigation: FooterItem[] = [
	{ name: "Product", href: "/#feature-modern-teams" },
	{ name: "About us", href: GITHUB_URL, external: true },
	{ name: "Pricing", href: "/pricing" },
	{ name: "FAQ", href: "/faq" },
	{ name: "Contact", href: GITHUB_ISSUES_URL, external: true },
	{ name: "X", href: "https://x.com/klicelabs", external: true, arrow: true },
	{
		name: "LinkedIn",
		href: "https://www.linkedin.com/company/klicelabs/",
		external: true,
		arrow: true,
	},
];

const legal = [
	{ name: "Privacy Policy", href: "/privacy" },
	{ name: "Terms", href: "/terms" },
] as const;

export function LandingFooter() {
	return (
		<footer className="flex flex-col items-center">
			<div className="container flex flex-col items-center gap-6 pt-20 md:pt-24 lg:pt-28">
				<nav aria-label="Footer">
					<ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 font-medium text-sm md:text-[15px]">
						{navigation.map((item) =>
							item.external ? (
								<li key={item.name}>
									<a
										href={item.href}
										target="_blank"
										rel="noreferrer"
										className="flex items-center gap-0.5 transition-opacity hover:opacity-75"
									>
										{item.name}
										{item.arrow ? (
											<ArrowUpRight aria-hidden className="size-4" />
										) : null}
									</a>
								</li>
							) : (
								<li key={item.name}>
									<Link
										href={item.href}
										className="transition-opacity hover:opacity-75"
									>
										{item.name}
									</Link>
								</li>
							),
						)}
					</ul>
				</nav>

				<ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-muted-foreground text-sm">
					{legal.map((item) => (
						<li key={item.name}>
							<Link
								href={item.href}
								className="transition-opacity hover:opacity-75"
							>
								{item.name}
							</Link>
						</li>
					))}
					<li>© 2026 klicelabs</li>
				</ul>
			</div>

			<div
				aria-hidden
				className="landing-footer-wordmark mt-10 flex w-full justify-center md:mt-14 lg:mt-20"
			>
				<p className="landing-wordmark whitespace-nowrap">kTab</p>
			</div>
		</footer>
	);
}
