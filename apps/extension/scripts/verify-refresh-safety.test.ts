import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

async function runFixture(script: string, mode: string) {
	const child = Bun.spawn([process.execPath, script, mode], {
		cwd: fileURLToPath(new URL("..", import.meta.url)),
		stdout: "pipe",
		stderr: "pipe",
	});
	const [exit, stderr] = await Promise.all([
		child.exited,
		new Response(child.stderr).text(),
	]);
	expect(stderr).toBe("");
	expect(exit).toBe(0);
}

test.each(["stale", "adopted", "fatal"])("refresh safety: %s", async (mode) => {
	await runFixture("scripts/fixtures/refresh-stale-owner.ts", mode);
});

test(
	"refresh retry: transient capture failure recovers the card",
	{ timeout: 60_000 },
	async () => {
		await runFixture("scripts/fixtures/refresh-retry.ts", "flaky-capture");
	},
);

test(
	"refresh retry: window creation failure does not cascade to the batch",
	{ timeout: 60_000 },
	async () => {
		await runFixture("scripts/fixtures/refresh-retry.ts", "window-fail");
	},
);

test(
	"refresh lane: 20 cards land through one focused lane tab (real-Chrome capture semantics)",
	{ timeout: 240_000 },
	async () => {
		await runFixture("scripts/fixtures/refresh-retry.ts", "lane-reuse");
	},
);

test(
	"refresh lane: focus loss pauses the batch and resumes without item errors",
	{ timeout: 90_000 },
	async () => {
		await runFixture("scripts/fixtures/refresh-retry.ts", "focus-pause");
	},
);

test(
	"refresh lane: closing the capture window recreates the lane once and completes",
	{ timeout: 90_000 },
	async () => {
		await runFixture("scripts/fixtures/refresh-retry.ts", "window-closed");
	},
);

test(
	"refresh lane: Chrome debugger background tabs — zero windows, zero focus/activation, one attach, one screenshot per card",
	{ timeout: 90_000 },
	async () => {
		await runFixture("scripts/fixtures/refresh-retry.ts", "debugger-lane");
	},
);

test(
	"refresh lane: Firefox stale-background captureTab bridge — zero windows, zero focus/activation, zero captureVisibleTab, one bridge capture per card",
	{ timeout: 90_000 },
	async () => {
		await runFixture("scripts/fixtures/refresh-retry.ts", "tabcapture-bridge");
	},
);
