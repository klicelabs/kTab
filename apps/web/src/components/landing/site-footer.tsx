import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { GITHUB_ISSUES_URL, GITHUB_URL } from "@/lib/install";
import { BrandTile } from "./brand-tile";

/** A useful close, not another section: the product, a way to follow it,
 * and the handful of destinations a visitor may actually need. */
export function SiteFooter() {
	return (
		<footer className="pb-8">
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<div
					className={cn(
						"ktab-squircle overflow-hidden rounded-(--shape-panel) bg-(--landing-card) [--squircle-r:var(--shape-panel-fallback)]",
					)}
				>
					<div className="grid gap-10 px-6 py-10 sm:px-10 sm:py-12 md:grid-cols-[1fr_auto] md:items-end">
						<div>
							<Link
								href="/"
								aria-label="kTab home"
								className="inline-flex items-center gap-3"
							>
								<BrandTile size={40} elevated={false} />
								<span className="font-brand font-semibold text-[20px] tracking-[-0.03em]">
									kTab
								</span>
							</Link>
							<h2 className="landing-h2 mt-8 max-w-[13ch] text-foreground">
								A better place to begin.
							</h2>
							<p className="landing-body mt-4 max-w-[38ch]">
								Free, local and made for the tabs you open every day.
							</p>
						</div>
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							className={cn(
								"inline-flex min-h-11 w-fit items-center gap-2 bg-foreground px-5 font-medium text-[15px] text-background transition-[transform,opacity] duration-150 ease-out hover:opacity-85 active:scale-[0.97]",
								ktabShape("control"),
							)}
						>
							Follow kTab on GitHub
							<ArrowUpRight aria-hidden className="size-4" />
						</a>
					</div>

					<div className="flex flex-col gap-6 border-foreground/8 border-t px-6 py-6 text-[14px] sm:px-10 md:flex-row md:items-center md:justify-between">
						<nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3">
							<FooterLink href="#features">Features</FooterLink>
							<FooterLink href={GITHUB_URL} external>
								Repository
							</FooterLink>
							<FooterLink href={GITHUB_ISSUES_URL} external>
								Feedback
							</FooterLink>
							<FooterLink href="/privacy">Privacy</FooterLink>
							<FooterLink href="/terms">Terms</FooterLink>
						</nav>
						<p className="shrink-0 text-(--landing-muted)">© 2026 klicelabs</p>
					</div>
				</div>
			</div>
		</footer>
	);
}

/** Internal destinations stay typed for the router; external URLs are only
 * ever rendered as plain anchors, never handed to `<Link>`. */
type FooterLinkProps = { children: React.ReactNode } & (
	| { href: "/" | "#features" | "/privacy" | "/terms"; external?: false }
	| { href: string; external: true }
);

function FooterLink({ href, external, children }: FooterLinkProps) {
	const className =
		"inline-flex min-h-9 items-center text-(--landing-muted) underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline";

	return external ? (
		<a href={href} target="_blank" rel="noreferrer" className={className}>
			{children}
		</a>
	) : (
		<Link href={href} className={className}>
			{children}
		</Link>
	);
}
