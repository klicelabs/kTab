import { cn } from "@ktab/ui/lib/utils";
import Image from "next/image";

type Company = {
	name: string;
	logo: string;
	width: number;
	height: number;
	href: string;
};

const topRowCompanies: Company[] = [
	{
		name: "Mercury",
		logo: "/l1/logos/mercury.svg",
		width: 143,
		height: 26,
		href: "https://mercury.com",
	},
	{
		name: "Watershed",
		logo: "/l1/logos/watershed.svg",
		width: 154,
		height: 31,
		href: "https://watershed.com",
	},
	{
		name: "Retool",
		logo: "/l1/logos/retool.svg",
		width: 113,
		height: 22,
		href: "https://retool.com",
	},
	{
		name: "Descript",
		logo: "/l1/logos/descript.svg",
		width: 112,
		height: 27,
		href: "https://descript.com",
	},
];

const bottomRowCompanies: Company[] = [
	{
		name: "Perplexity",
		logo: "/l1/logos/perplexity.svg",
		width: 141,
		height: 32,
		href: "https://perplexity.com",
	},
	{
		name: "Monzo",
		logo: "/l1/logos/monzo.svg",
		width: 104,
		height: 18,
		href: "https://monzo.com",
	},
	{
		name: "Ramp",
		logo: "/l1/logos/ramp.svg",
		width: 105,
		height: 28,
		href: "https://ramp.com",
	},
	{
		name: "Raycast",
		logo: "/l1/logos/raycast.svg",
		width: 128,
		height: 33,
		href: "https://raycast.com",
	},
	{
		name: "Arc",
		logo: "/l1/logos/arc.svg",
		width: 90,
		height: 28,
		href: "https://arc.net",
	},
];

export function Logos() {
	return (
		<section className="overflow-hidden pb-28 lg:pb-32">
			<div className="container space-y-10 lg:space-y-16">
				<div className="text-center">
					<h2 className="mb-4 text-balance text-xl md:text-2xl lg:text-3xl">
						Made for the way you work.
						<br className="max-md:hidden" />
						<span className="text-muted-foreground">
							From the first tab to the last thing you do today.
						</span>
					</h2>
				</div>

				<div className="flex w-full flex-col items-center gap-8">
					<LogoRow companies={topRowCompanies} gridClassName="grid-cols-4" />
					<LogoRow companies={bottomRowCompanies} gridClassName="grid-cols-5" />
				</div>
			</div>
		</section>
	);
}

function LogoRow({
	companies,
	gridClassName,
}: {
	companies: Company[];
	gridClassName: string;
}) {
	return (
		<>
			<div className="hidden w-full md:block">
				<div
					className={cn(
						"grid items-center justify-items-center gap-x-20 lg:gap-x-28",
						gridClassName,
					)}
				>
					{companies.map((company) => (
						<a
							key={company.name}
							href={company.href}
							target="_blank"
							rel="noreferrer"
						>
							<Image
								src={company.logo}
								alt={`${company.name} logo`}
								width={company.width}
								height={company.height}
								className="object-contain opacity-50 transition-opacity hover:opacity-70 dark:invert"
							/>
						</a>
					))}
				</div>
			</div>

			{/* The L1 mobile marquee becomes a native scroll row: same logos,
			    no extra animation dependency on the site. */}
			<div className="scrollbar-none flex w-full gap-8 overflow-x-auto md:hidden">
				{companies.map((company) => (
					<a
						key={company.name}
						href={company.href}
						target="_blank"
						rel="noreferrer"
						className="shrink-0 transition-opacity hover:opacity-70"
					>
						<Image
							src={company.logo}
							alt={`${company.name} logo`}
							width={company.width}
							height={company.height}
							className="object-contain dark:invert"
						/>
					</a>
				))}
			</div>
		</>
	);
}
