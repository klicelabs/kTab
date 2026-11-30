import type { Metadata } from "next";

import {
	LegalArticle,
	LegalSection,
} from "@/components/landing/l1/legal-article";
import { LandingPageShell } from "@/components/landing/l1/page-shell";
import { GITHUB_ISSUES_URL, GITHUB_URL } from "@/lib/install";

export const metadata: Metadata = {
	title: "Terms — kTab",
	description:
		"The terms that apply to the kTab browser extension and website.",
};

export default function TermsPage() {
	return (
		<LandingPageShell>
			<LegalArticle
				title="Terms"
				intro="These terms cover the kTab browser extension and this website. They are deliberately short, because the product is deliberately simple."
				updated="November 11, 2026"
			>
				<LegalSection title="Using kTab">
					<p>
						kTab is a browser extension that replaces your new tab page with a
						personal dashboard. You may use it for personal or professional
						purposes at no cost.
					</p>
					<p>
						The source code is published at{" "}
						<a
							href={GITHUB_URL}
							target="_blank"
							rel="noreferrer"
							className="rounded-sm text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
						>
							github.com/klicelabs/kTab
						</a>
						. Use, modification and redistribution of the source are governed by
						the license stated in that repository.
					</p>
				</LegalSection>

				<LegalSection title="Your data is yours">
					<p>
						The dashboard you build belongs to you. kTab claims no rights over
						your cards, folders, screenshots or wallpapers, and stores them on
						your device as described in the{" "}
						<a
							href="/privacy"
							className="rounded-sm text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
						>
							Privacy
						</a>{" "}
						page.
					</p>
				</LegalSection>

				<LegalSection title="Store distribution">
					<p>
						When kTab is installed from the Chrome Web Store or Firefox Add-ons,
						that store&apos;s own terms apply alongside these terms. Store
						listings are operated by their respective platforms, not by
						klicelabs.
					</p>
				</LegalSection>

				<LegalSection title="Provided as is">
					<p>
						kTab is provided &ldquo;as is&rdquo;, without warranties of any
						kind, express or implied, to the extent permitted by law. klicelabs
						is not liable for lost data, lost profits, or damages arising from
						use of the extension or this website. Keep a backup of anything you
						cannot afford to lose — the extension can export one.
					</p>
				</LegalSection>

				<LegalSection title="Changes">
					<p>
						These terms may be updated as the product changes. The current
						version always lives at this address, and material changes are
						visible in the public repository history.
					</p>
				</LegalSection>

				<LegalSection title="Contact">
					<p>
						Questions about these terms belong in the public issue tracker:{" "}
						<a
							href={GITHUB_ISSUES_URL}
							target="_blank"
							rel="noreferrer"
							className="rounded-sm text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
						>
							github.com/klicelabs/kTab/issues
						</a>
						.
					</p>
				</LegalSection>
			</LegalArticle>
		</LandingPageShell>
	);
}
