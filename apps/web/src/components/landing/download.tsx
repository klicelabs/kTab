import { ktabShape } from "@ktab/ui/lib/shapes";

import { INSTALL_TARGETS } from "@/lib/install";
import { InstallCta } from "./install-cta";

/**
 * The download section. The CTA stays honest: store listings do not
 * exist yet, so it says so and points at the repository — exactly the
 * logic in lib/install.ts, which flips to real store links on launch.
 */
export function Download() {
	return (
		<section
			id="download"
			className="relative scroll-mt-24 py-(--landing-section-gap)"
			aria-labelledby="download-title"
		>
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<div className="face-panel-solid ktab-squircle relative overflow-hidden rounded-(--shape-panel) px-6 py-14 shadow-panel-clean ring-1 ring-black/[0.07] [--squircle-r:var(--shape-panel-fallback,17px)] sm:px-14 sm:py-16 dark:ring-white/[0.08]">
					<div className="flex flex-col items-center gap-5 text-center">
						<h2
							id="download-title"
							className="landing-h2 max-w-[20ch] text-foreground"
						>
							Add kTab to your browser.
						</h2>
						<p className="landing-lede max-w-[46ch]">
							Free, local, and built in the open. It replaces your new tab in
							Chrome and Firefox.
						</p>
						<InstallCta className="mt-2" />
					</div>

					<div className="mx-auto mt-12 flex max-w-md flex-col gap-2 border-black/[0.06] border-t pt-8 dark:border-white/[0.08]">
						{["chrome", "firefox"].map((id) => {
							const target = INSTALL_TARGETS[id as "chrome" | "firefox"];
							return (
								<div
									key={id}
									className="flex items-center justify-between gap-4 text-[13px]"
								>
									<span className="text-muted-foreground">
										{target.storeName}
									</span>
									<span
										className={`bg-black/[0.05] px-2.5 py-1 font-medium text-[11px] text-foreground/70 dark:bg-white/[0.07] ${ktabShape("pill")}`}
									>
										{target.url ? "Available" : "In preparation"}
									</span>
								</div>
							);
						})}
					</div>
				</div>
			</div>
		</section>
	);
}
