import { InstallCtaLink } from "../../l1/install-cta";
import { KtabSymbol } from "../ktab-symbol";

const BROWSERS = ["Chrome", "Firefox", "Edge"] as const;

export function FinalCta() {
	return (
		<section className="v2-final" aria-labelledby="final-title">
			<div className="container">
				<div className="v2-cta-panel ktab-squircle">
					<div className="flex flex-col items-center text-center">
						<KtabSymbol size={72} animate />
						<h2
							id="final-title"
							className="landing-display mt-8 max-w-[18ch] text-white"
						>
							Your browser opens here.
						</h2>
						<p className="landing-lede mt-5 max-w-[46ch] text-white/65">
							Install once. Every fresh start belongs to you.
						</p>

						<div className="mt-9">
							<InstallCtaLink />
						</div>

						<ul className="mt-6 flex items-center gap-5 text-[12px] text-white/55">
							{BROWSERS.map((browser) => (
								<li key={browser} className="flex items-center gap-1.5">
									{/* biome-ignore lint/performance/noImgElement: bundled brand mark */}
									<img
										src={`/logos/${browser.toLowerCase()}.svg`}
										alt=""
										width={14}
										height={14}
										className="size-3.5 opacity-70"
										draggable={false}
									/>
									{browser}
								</li>
							))}
						</ul>

						<p className="mt-8 max-w-[52ch] text-[12px] text-white/55 leading-relaxed">
							Free, local, no account. Store listings are not live yet, so the
							button opens the repository with install instructions.
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}
