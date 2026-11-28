import Link from "next/link";
import type { CSSProperties } from "react";

import { GITHUB_URL } from "@/lib/install";
import { BrandTile } from "./brand-tile";
import { SiteNav } from "./site-nav";

/**
 * The placeholder surface for sections that have not shipped yet.
 *
 * Kept deliberately spare: the same nav, one statement, one honest
 * line, and the two ways out. When a page ships, this component is
 * replaced — nothing here pretends to be content.
 */
export function ComingSoon({
	title,
	description,
}: {
	title: string;
	description: string;
}) {
	return (
		<div id="top" className="flex min-h-dvh flex-col bg-[#0d0d0f] text-white">
			<SiteNav />
			<main className="flex flex-1 flex-col items-center justify-center gap-5 px-(--landing-gutter) py-24 text-center">
				<div
					className="wake-scale relative"
					style={{ "--wake-delay": "0s" } as CSSProperties}
				>
					<div
						aria-hidden
						className="absolute -inset-3 rounded-[26px] bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--landing-accent)_24%,transparent),transparent)]"
					/>
					<div className="relative">
						<BrandTile size={56} elevated={false} />
					</div>
				</div>
				<p
					className="wake font-medium text-[13px] text-white/48"
					style={{ "--wake-delay": "0.05s" } as CSSProperties}
				>
					Coming soon
				</p>
				<h1
					className="wake max-w-[16ch] text-center font-semibold text-[clamp(2.25rem,1.2rem+4vw,4.25rem)] leading-[1.05] tracking-[-0.04em]"
					style={{ "--wake-delay": "0.1s" } as CSSProperties}
				>
					{title}
				</h1>
				<p
					className="wake mx-auto mt-1 max-w-[44ch] text-center text-[16px] text-white/60 leading-[1.6]"
					style={{ "--wake-delay": "0.15s" } as CSSProperties}
				>
					{description}
				</p>
				<div
					className="wake mt-4 flex flex-wrap items-center justify-center gap-3"
					style={{ "--wake-delay": "0.2s" } as CSSProperties}
				>
					<Link
						href="/"
						className={
							"inline-flex h-11 items-center rounded-full bg-(--landing-accent) px-6 font-medium text-[14.5px] text-white transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96]"
						}
					>
						Back home
					</Link>
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className={
							"inline-flex h-11 items-center rounded-full bg-white/[0.07] px-5 font-medium text-[14.5px] text-white/86 ring-1 ring-white/[0.12] transition-[background-color,transform] duration-150 ease-out hover:bg-white/[0.11] active:scale-[0.96]"
						}
					>
						Follow on GitHub
					</a>
				</div>
			</main>
		</div>
	);
}
