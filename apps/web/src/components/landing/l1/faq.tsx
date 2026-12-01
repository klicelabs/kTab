"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { GITHUB_ISSUES_URL } from "@/lib/install";

const questions = [
	{
		question: "Is kTab free?",
		answer: "Yes. The dashboard is free and local, with no account and no ads.",
	},
	{
		question: "Do I need an account?",
		answer: "No. kTab works from the first open, entirely on your device.",
	},
	{
		question: "Where is my dashboard stored?",
		answer:
			"On your device. Your links and folders stay local. Wallpaper search sends only a short query to a public proxy, and the image comes directly from Pexels.",
	},
	{
		question: "Which browsers are supported?",
		answer: "Chrome, Firefox and Edge. Safari has no listing yet.",
	},
	{
		question: "How do I install it?",
		answer:
			"Open the project on GitHub and follow the current install instructions. Store listings are not live yet.",
	},
	{
		question: "Can I bring my bookmarks?",
		answer:
			"Yes. Import a bookmark HTML file from Chromium, Firefox or Vivaldi. Cards fill in as you visit.",
	},
	{
		question: "What's coming later?",
		answer:
			"Cross-device sync, cloud backup, bento widgets, AI organization and semantic search are planned. None are available today.",
	},
	{
		question: "How do I report a problem?",
		answer:
			"Open an issue in the kTab repository and tell us what you expected to happen.",
	},
] as const;

export function FAQ({ headerTag = "h2" }: { headerTag?: "h1" | "h2" }) {
	const Heading = headerTag;
	const [openIndex, setOpenIndex] = useState<number | null>(null);

	return (
		<section
			id="faq"
			className="landing-section landing-tile-light relative isolate overflow-hidden"
			aria-labelledby="faq-title"
		>
			{/* The approved blue corner wash stays on this section. */}
			<div
				aria-hidden
				className="landing-hero-wash pointer-events-none absolute inset-x-0 top-0 -z-10"
			/>

			<div className="container max-w-5xl">
				<div className="landing-section-head max-w-2xl">
					<Heading id="faq-title" className="landing-title">
						Questions? We&apos;ve got answers.
					</Heading>
					<p className="landing-body-copy mt-5">
						If something isn&apos;t here,{" "}
						<a
							href={GITHUB_ISSUES_URL}
							target="_blank"
							rel="noreferrer"
							className="underline underline-offset-4"
						>
							open an issue
						</a>{" "}
						and we&apos;ll take a look.
					</p>
				</div>

				{/* One column, full available width — no category grid. */}
				<div className="flex flex-col">
					{questions.map((item, index) => {
						const open = openIndex === index;
						return (
							<div
								key={item.question}
								className="landing-faq-item"
								data-open={open}
							>
								<h3>
									<button
										type="button"
										id={`faq-trigger-${index}`}
										aria-expanded={open}
										aria-controls={`faq-panel-${index}`}
										onClick={() => setOpenIndex(open ? null : index)}
										className="landing-faq-trigger flex w-full items-center justify-between gap-6 py-5 text-left"
									>
										<span className="landing-card-title text-foreground">
											{item.question}
										</span>
										<ChevronDown
											aria-hidden
											className="landing-faq-chevron size-5 shrink-0 text-muted-foreground"
										/>
									</button>
								</h3>
								<section
									id={`faq-panel-${index}`}
									aria-labelledby={`faq-trigger-${index}`}
									className="landing-faq-panel"
								>
									<div>
										<p className="landing-body-copy max-w-[70ch] pb-5">
											{item.answer}
										</p>
									</div>
								</section>
							</div>
						);
					})}
				</div>
			</div>
		</section>
	);
}
