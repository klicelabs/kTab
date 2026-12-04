import { defineConfig } from "wxt";
import { createManifest } from "./manifest";

// See https://wxt.dev/api/config.html
export default defineConfig({
	modules: ["@wxt-dev/module-react"],
	manifestVersion: 3,
	dev: {
		server: {
			// The dev server URL is baked into .output/*-mv3-dev/*.html. If a second
			// instance silently fails over to another port (or the server dies), the
			// loaded extension keeps requesting scripts from a dead port and the
			// newtab/popup render as an empty dark screen. Fail fast instead.
			port: 5555,
			strictPort: true,
		},
	},
	manifest: createManifest,
	zip: {
		// AMO sources zip must cover the whole workspace: bun.lock and the
		// workspace packages (@ktab/ui, @ktab/env, @ktab/config) live at the
		// repo root, not in apps/extension.
		sourcesRoot: "../..",
		excludeSources: [
			"apps/web/**",
			"apps/fumadocs/**",
			"docs/**",
			"ruvector.db",
			// Agent working material, not build sources: knowledge-graph
			// output and captured session transcripts.
			"graphify-out/**",
			"pi-session-*.html",
			// Local legacy artifact, not part of the extension's source tree.
			"apps/_old-background.ts",
			// Local benchmark outputs and investigation captures can include old
			// release archives; they are not source code for the AMO submission.
			"apps/extension/scripts/results/**",
			"pexels-*.png",
		],
	},
	vite: () => ({
		resolve: {
			// Bun's isolated node_modules layout exposes react via multiple paths
			// (workspace junction + .bun store). Without dedupe, rolldown emits two
			// React instances and hooks crash with a null dispatcher
			// ("can't access property \"useEffect\", f.H is null").
			dedupe: ["react", "react-dom"],
		},
	}),
});
