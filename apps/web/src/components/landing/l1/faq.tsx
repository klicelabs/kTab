import { ChevronDown } from "lucide-react";

import { GITHUB_ISSUES_URL } from "@/lib/install";

/** The L1 FAQ grid and category list, now answering questions about kTab. */
const categories = [
	{
		title: "Getting started",
		questions: [
			{
				question: "How do I install kTab?",
				answer:
					"Open the project on GitHub and follow the current install instructions. Store listings are not live yet, so the repository is the one place to follow for the release.",
			},
			{
				question: "Which browsers are supported?",
				answer:
					"Chrome, Firefox and Edge are the launch targets. Safari has no extension listing yet, so it is not supported at launch.",
			},
			{
				question: "Do I need an account?",
				answer:
					"No. The dashboard works locally from the first open, with no sign-in.",
			},
		],
	},
	{
		title: "Your data",
		questions: [
			{
				question: "Where is my dashboard data stored?",
				answer:
					"On your device. kTab is local-first by design and does not send your links, folders or cards to a server.",
			},
			{
				question: "Does anything leave the device?",
				answer:
					"Wallpaper search sends only the search text to a small public proxy. The image itself is fetched directly from Pexels.",
			},
		],
	},
	{
		title: "Plans & support",
		questions: [
			{
				question: "Is kTab free?",
				answer:
					"Yes. The core dashboard is free and local, with no ads and no account requirement. Sync and backup are planned, not shipped.",
			},
			{
				question: "How do I report a problem?",
				answer:
					"Open an issue in the kTab repository and describe what you expected to happen.",
			},
		],
	},
];

export function FAQ({ headerTag = "h2" }: { headerTag?: "h1" | "h2" }) {
	const Heading = headerTag;

	return (
		<section id="faq" className="py-28 lg:py-32">
			<div className="container max-w-5xl">
				<div className="mx-auto grid gap-16 lg:grid-cols-2">
					<div className="space-y-4">
						<Heading className="text-2xl tracking-tight md:text-4xl lg:text-5xl">
							Got questions?
						</Heading>
						<p className="max-w-md text-muted-foreground leading-snug lg:mx-auto">
							If you can't find what you're looking for,{" "}
							<a
								href={GITHUB_ISSUES_URL}
								target="_blank"
								rel="noreferrer"
								className="underline underline-offset-4"
							>
								get in touch
							</a>
							.
						</p>
					</div>

					<div className="grid gap-6 text-start">
						{categories.map((category) => (
							<div key={category.title}>
								<h3 className="border-b py-4 text-muted-foreground">
									{category.title}
								</h3>
								<div>
									{category.questions.map((item) => (
										<details key={item.question} className="group border-b">
											<summary className="flex flex-1 items-center justify-between py-4 text-left font-medium text-sm transition-all hover:underline [&::-webkit-details-marker]:hidden">
												{item.question}
												<ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
											</summary>
											<p className="overflow-hidden pb-4 text-muted-foreground text-sm">
												{item.answer}
											</p>
										</details>
									))}
								</div>
							</div>
						))}
					</div>
				</div>
			</div>
		</section>
	);
}
