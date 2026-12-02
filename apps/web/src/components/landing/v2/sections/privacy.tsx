import { HardDrive, Lock, WifiOff } from "lucide-react";

import { PrivacyDiagram } from "../illustrations/privacy-diagram";

const facts = [
	{
		icon: Lock,
		title: "No account.",
		copy: "There is nothing to sign in to. kTab opens ready on the first install.",
	},
	{
		icon: HardDrive,
		title: "Stored here.",
		copy: "Your pages, folders and settings live in your browser, not on a server.",
	},
	{
		icon: WifiOff,
		title: "Works offline.",
		copy: "The start page is already on disk. A lost connection changes nothing.",
	},
];

export function PrivacySection() {
	return (
		<section
			id="privacy"
			className="landing-section"
			aria-labelledby="privacy-title"
		>
			<div className="container">
				<div className="v2-privacy-top">
					<div className="v2-privacy-head">
						<p className="landing-eyebrow">Privacy</p>
						<h2 id="privacy-title" className="landing-title mt-5 max-w-[16ch]">
							Yours, on your device.
						</h2>
						<p className="landing-lede mt-5 max-w-[46ch]">
							A start page should not need an account to be useful. kTab keeps
							your space local, and keeps the network out of it.
						</p>
					</div>

					<div className="v2-privacy-figure ktab-squircle">
						<PrivacyDiagram />
					</div>
				</div>

				<div className="v2-fact-grid">
					{facts.map((fact) => (
						<div key={fact.title} className="v2-fact">
							<fact.icon
								aria-hidden
								className="size-5 text-muted-foreground"
								strokeWidth={1.5}
							/>
							<h3 className="mt-5 font-semibold text-[19px] tracking-[-0.015em]">
								{fact.title}
							</h3>
							<p className="mt-2 max-w-[32ch] text-[15px] text-muted-foreground leading-relaxed">
								{fact.copy}
							</p>
						</div>
					))}
				</div>
			</div>
		</section>
	);
}
