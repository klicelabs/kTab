"use client";

import { Toaster } from "@ktab/ui/components/sonner";
import { MotionConfig } from "motion/react";

import { ThemeProvider } from "./theme-provider";

export default function Providers({ children }: { children: React.ReactNode }) {
	return (
		<ThemeProvider
			attribute="class"
			defaultTheme="system"
			enableSystem
			disableTransitionOnChange
		>
			{/* `reducedMotion="user"` makes every motion component honour the OS
          preference: transforms and layout animations collapse to instant
          state changes while opacity cross-fades still play. */}
			<MotionConfig reducedMotion="user">{children}</MotionConfig>
			<Toaster richColors />
		</ThemeProvider>
	);
}
