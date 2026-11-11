import "@ktab/env/web";
import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	typedRoutes: true,
	reactCompiler: true,
	transpilePackages: ["shiki"],
	devIndicators: false,
	// The monorepo root, so Turbopack does not mistake a sibling checkout's
	// lockfile for the workspace root when this app runs from a git worktree.
	turbopack: {
		root: path.resolve(process.cwd(), "../.."),
	},
};

export default nextConfig;
