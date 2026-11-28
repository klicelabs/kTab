import Link from "next/link";

import { GITHUB_URL } from "@/lib/install";

export function SiteFooter() {
	return (
		<footer className="border-black/[0.06] border-t dark:border-white/[0.08]">
			<div className="mx-auto flex w-full max-w-(--landing-container) flex-col items-center justify-between gap-4 px-(--landing-gutter) py-8 sm:flex-row">
				<div className="flex items-center gap-2.5">
					{/* biome-ignore lint/performance/noImgElement: fixed-size brand mark */}
					<img
						src="/brand/ktab-icon-48.png"
						alt=""
						width={22}
						height={22}
						className="ktab-squircle rounded-[6px]"
					/>
					<span className="font-heading font-semibold text-[13px] tracking-[-0.02em]">
						kTab
					</span>
					<span className="text-[13px] text-muted-foreground">
						© 2026 klicelabs
					</span>
				</div>
				<nav aria-label="Footer">
					<ul className="flex items-center gap-5 text-[13px] text-muted-foreground">
						<li>
							<Link
								href="/privacy"
								className="transition-colors duration-150 hover:text-foreground"
							>
								Privacy
							</Link>
						</li>
						<li>
							<Link
								href="/terms"
								className="transition-colors duration-150 hover:text-foreground"
							>
								Terms
							</Link>
						</li>
						<li>
							<a
								href={GITHUB_URL}
								target="_blank"
								rel="noreferrer"
								className="transition-colors duration-150 hover:text-foreground"
							>
								GitHub
							</a>
						</li>
					</ul>
				</nav>
			</div>
		</footer>
	);
}
