import type { Metadata } from "next";

import {
	LegalArticle,
	LegalSection,
} from "@/components/landing/l1/legal-article";
import { LandingPageShell } from "@/components/landing/l1/page-shell";
import { GITHUB_ISSUES_URL } from "@/lib/install";

export const metadata: Metadata = {
	title: "Privacy — kTab",
	description:
		"What kTab stores, where it lives, and the one network call the extension can make.",
};

export default function PrivacyPage() {
	return (
		<LandingPageShell>
			<LegalArticle
				title="Privacy"
				intro="kTab is a local-first browser dashboard. This page describes exactly what the extension stores, where it lives, and the single case in which anything leaves your browser."
				updated="November 11, 2026"
			>
				<LegalSection title="What kTab stores">
					<p>
						Your dashboard — cards, folders, ordering and appearance settings —
						is stored in your browser&apos;s extension storage on your own
						device. Screenshots and custom wallpaper images are stored in your
						browser&apos;s IndexedDB. There is no kTab account and no kTab
						server that holds your library.
					</p>
					<p>
						Removing the extension removes this data with it. You can also
						export a backup from the extension at any time.
					</p>
				</LegalSection>

				<LegalSection title="What leaves your device">
					<p>
						Nothing, unless you search for a wallpaper. Wallpaper search sends
						your query and page number to a public proxy operated for kTab,
						which forwards them to Pexels. The proxy does not attach an account,
						a device identifier, or your browsing history. Photo files are then
						loaded directly from Pexels.
					</p>
					<p>
						Card screenshots are captured locally with the browser&apos;s own
						capture API and never uploaded.
					</p>
				</LegalSection>

				<LegalSection title="No accounts, no ads, no resale">
					<p>
						kTab works fully signed-out. There is no account to create, no
						advertising, no sponsored cards, and no sale or sharing of your
						library with third parties.
					</p>
				</LegalSection>

				<LegalSection title="This website">
					<p>
						The landing page sets no advertising or analytics cookies. Your
						theme choice (System, Light or Dark) is kept in your browser&apos;s
						local storage so the page opens the way you left it. Repository
						metrics shown on the page are read from GitHub&apos;s public API on
						the server.
					</p>
				</LegalSection>

				<LegalSection title="Questions">
					<p>
						Privacy questions are welcome in the public issue tracker:{" "}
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
