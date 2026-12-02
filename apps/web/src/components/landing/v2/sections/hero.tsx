"use client";

import { ArrowDown } from "lucide-react";
import { useEffect, useState } from "react";

import { InstallCtaLink } from "../../l1/install-cta";
import { HeroScrollStage } from "../demo/hero-scroll-stage";
import { KtabSymbol } from "../ktab-symbol";

function useLocalClock() {
	const [now, setNow] = useState<Date | null>(null);

	useEffect(() => {
		const tick = () => setNow(new Date());
		tick();
		const id = window.setInterval(tick, 30_000);
		return () => window.clearInterval(id);
	}, []);

	return now;
}

export function HeroV2() {
	const now = useLocalClock();
	const time = now
		? now.toLocaleTimeString("en-US", {
				hour: "2-digit",
				minute: "2-digit",
				hour12: false,
			})
		: "09:41";
	const date = now
		? now.toLocaleDateString("en-US", {
				weekday: "long",
				month: "long",
				day: "numeric",
			})
		: "Tuesday, December 2";

	return (
		<section
			className="landing-section relative isolate pt-0"
			aria-labelledby="hero-title"
		>
			<div className="landing-nav-offset" />

			<div className="container flex flex-col items-center text-center">
				<div className="landing-hero-mark">
					<KtabSymbol size={52} animate />
				</div>
				<p className="landing-eyebrow">Free. Local. No account.</p>

				<h1 id="hero-title" className="landing-hero-title mt-6 max-w-[16ch]">
					The start page your browser was missing.
				</h1>

				<p className="landing-lede mt-6 max-w-[52ch] text-balance">
					Every link, folder and widget you use daily, on one calm page that
					opens in an instant, and stays on your device.
				</p>

				<div className="mt-9 flex flex-col items-center gap-5">
					<InstallCtaLink />
					<a
						href="#folders"
						className="landing-text-link inline-flex items-center gap-1.5"
					>
						See how it works
						<ArrowDown aria-hidden className="size-3.5" />
					</a>
				</div>
			</div>

			<div className="container mt-[var(--landing-image-air)]">
				<div
					className="mx-auto w-full max-w-[1120px]"
					role="img"
					aria-label={`The kTab start page over a dark flowing wallpaper: a folder bar, a clock reading ${time}, a search field, four folders and eight pinned sites.`}
				>
					<HeroScrollStage time={time} date={date} />
				</div>
			</div>
		</section>
	);
}
