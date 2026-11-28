"use client";

import { cn } from "@ktab/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

const FACTS = [
	{
		title: "Opens from your device",
		body: "Opening a new tab renders from local storage. The dashboard makes no network requests to appear.",
	},
	{
		title: "Direct manipulation, at refresh rate",
		body: "Drag, scroll, and rubber-band selection hold display-refresh frame rates in our profiling.",
	},
	{
		title: "Motion that never fights you",
		body: "Every animation runs on transform and opacity, so the interface stays responsive while it moves.",
	},
] as const;

/**
 * The performance band. "Performance is respect" is a product principle,
 * not marketing: the claims here are the ones the perf work supports.
 */
export function Performance() {
	const ref = useRef<HTMLDivElement | null>(null);
	const [inView, setInView] = useState(false);

	useEffect(() => {
		const node = ref.current;
		if (!node) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) {
					setInView(true);
					observer.disconnect();
				}
			},
			{ threshold: 0.4 },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, []);

	return (
		<section
			ref={ref}
			className="relative py-(--landing-section-gap)"
			aria-labelledby="performance-title"
		>
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<h2
					id="performance-title"
					className="landing-h2 max-w-[20ch] text-foreground"
				>
					Performance is respect.
				</h2>

				{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
				<svg
					aria-hidden
					viewBox="0 0 720 24"
					className="mt-8 h-6 w-full max-w-[46rem]"
					fill="none"
				>
					<path
						d="M2 21 H718"
						stroke="var(--foreground)"
						strokeOpacity="0.14"
						strokeWidth="1.5"
						className={cn(
							"transition-[stroke-dashoffset] duration-[1400ms] ease-out",
						)}
						strokeDasharray="718"
						strokeDashoffset={inView ? 0 : 718}
						pathLength={718}
						style={{ transitionDelay: "0.1s" }}
					/>
				</svg>

				<ol className="mt-10 grid gap-10 md:grid-cols-3">
					{FACTS.map((fact, index) => (
						<li
							key={fact.title}
							className={cn(
								"flex flex-col gap-2 transition-[opacity,transform] duration-700",
								inView
									? "translate-y-0 opacity-100"
									: "translate-y-3 opacity-0",
							)}
							style={{
								transitionDelay: `${0.15 + index * 0.12}s`,
								transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
							}}
						>
							<span className="font-medium text-[12px] text-foreground/35 tabular-nums">
								{String(index + 1).padStart(2, "0")}
							</span>
							<h3 className="landing-h3 text-foreground">{fact.title}</h3>
							<p className="landing-body max-w-[38ch]">{fact.body}</p>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}
