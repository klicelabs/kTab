import type { Metadata, Viewport } from "next";

import "../index.css";
import Providers from "@/components/providers";

const title = "kTab — Your browser, at home";
const description =
	"kTab turns every new tab into a calm, personal dashboard. Real screenshots, nested folders, and complete control — local-first, with no account required.";

export const metadata: Metadata = {
	title,
	description,
	applicationName: "kTab",
	keywords: [
		"new tab",
		"browser dashboard",
		"start page",
		"bookmarks",
		"local-first",
		"Chrome extension",
		"Firefox extension",
	],
	openGraph: {
		title,
		description,
		type: "website",
		siteName: "kTab",
	},
	twitter: {
		card: "summary_large_image",
		title,
		description,
	},
};

export const viewport: Viewport = {
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#ffffff" },
		{ media: "(prefers-color-scheme: dark)", color: "#171717" },
	],
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" suppressHydrationWarning>
			{/* Font smoothing lives here once, on the root, as the kTab interface
          does — never per component. */}
			<body className="antialiased">
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
