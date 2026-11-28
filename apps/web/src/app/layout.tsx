import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Inter, Unbounded } from "next/font/google";

import "../index.css";
import Providers from "@/components/providers";

/* Body copy runs Inter; display headings run Instrument Sans; the
   navbar wordmark runs Unbounded — the brand face, a wide geometric
   skeleton that reads as a logotype next to the two workhorse
   families. All load through next/font, which exposes each family as
   a CSS variable consumed by the theme in index.css. */
const inter = Inter({
	subsets: ["latin"],
	variable: "--font-inter",
	display: "swap",
});

const instrumentSans = Instrument_Sans({
	subsets: ["latin"],
	variable: "--font-instrument-sans",
	display: "swap",
});

const unbounded = Unbounded({
	subsets: ["latin"],
	variable: "--font-unbounded",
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
			<body
				className={`${inter.variable} ${instrumentSans.variable} ${unbounded.variable} antialiased`}
			>
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
