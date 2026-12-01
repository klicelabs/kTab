import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

import "../index.css";
import Providers from "@/components/providers";

/* One family across the site: Inter, the L2 face. Sizes and weights still
   follow the L1 hierarchy, set by the template's own classes and the
   landing-l1 tokens in index.css. */
const inter = Inter({
	subsets: ["latin"],
	variable: "--font-inter",
	display: "swap",
});

const title = "kTab — The start page your browser was missing";
const description =
	"kTab replaces the blank new tab with a fast, intentional space for your daily links, folders, and widgets. Free and local, running at native speed.";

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
		{ media: "(prefers-color-scheme: dark)", color: "#000000" },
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
			<body className={`${inter.variable} antialiased`}>
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
