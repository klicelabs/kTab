import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";

import { InstallCta } from "./install-cta";

export function DownloadSection() {
	return (
		<section
			id="download"
			aria-labelledby="download-title"
			className="scroll-mt-24 pt-[calc(var(--landing-section-gap)*0.4)] pb-[calc(var(--landing-section-gap)*0.6)]"
		>
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)]">
				<div
					className={cn(
						"relative overflow-hidden bg-card px-6 py-14 text-center sm:px-12 sm:py-20",
						ktabShape("panel"),
						"shadow-panel ring-1 ring-foreground/[0.06] dark:ring-white/[0.08]",
					)}
				>
					<div
						aria-hidden
						className="absolute inset-0 bg-[radial-gradient(65%_55%_at_50%_0%,color-mix(in_oklch,var(--foreground)_6%,transparent),transparent_72%)]"
					/>

					<div className="relative flex flex-col items-center">
						<p className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.16em]">
							Download
						</p>
						<h2
							id="download-title"
							className="mt-3 max-w-[26rem] text-balance font-semibold text-[clamp(2rem,4vw,3rem)] leading-[1.06] tracking-[-0.03em]"
						>
							Bring kTab home.
						</h2>
						<p className="mt-4 max-w-[32rem] text-pretty text-[14.5px] text-muted-foreground leading-[1.6]">
							Free, local-first and quiet. The Chrome Web Store and Firefox
							Add-ons listings are in preparation — the source is open today,
							and the button above already knows your browser.
						</p>

						<div className="mt-9">
							<InstallCta />
						</div>

						<p className="mt-7 text-[11.5px] text-muted-foreground tracking-[0.01em]">
							No account. No ads. Local by design.
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}
