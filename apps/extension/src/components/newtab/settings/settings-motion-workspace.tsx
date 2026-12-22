import { SidebarProvider } from "@ktab/ui/components/sidebar";
import {
	type ComponentProps,
	type ReactNode,
	startTransition,
	useCallback,
	useEffect,
	useState,
} from "react";
import {
	isSettingsLayoutOpen,
	settingsMotionStore,
	useSettingsMotionStore,
} from "../../../stores/settings-motion-store";
import { BackgroundLayer } from "../background-layer";
import { WeatherAtmosphereOverlay } from "../weather/weather-atmosphere-overlay";
import { WeatherRuntime } from "../weather/weather-runtime";
import { SettingsSidebar } from "./settings-sidebar";

type SettingsMotionWorkspaceProps = {
	children: ReactNode;
};

/** Static Home boundary: Settings must never invalidate the grid's layout. */
export function SettingsMotionWorkspace({
	children,
}: SettingsMotionWorkspaceProps) {
	return (
		// SidebarProvider is intentionally uncontrolled here. Its generic open
		// context wraps Home; changing it would propagate through the full grid.
		// Only the sibling Settings panel subscribes to its motion phase.
		// dvh, not vh: 100vh is the LARGE viewport (browser chrome hidden), so
		// on a phone the whole workspace — and every footer element anchored
		// to it (floating Settings, photo credit, Settings panel) — was born
		// below the visible area whenever the address bar showed. 100dvh
		// tracks the visible viewport as the chrome appears/disappears.
		<SidebarProvider className="settings-workspace relative h-dvh min-h-dvh w-full min-w-0 overflow-hidden bg-neutral-100 dark:bg-[#252525]">
			{children}
		</SidebarProvider>
	);
}

export function SettingsMotionFrame({
	children,
	...props
}: ComponentProps<"div">) {
	return (
		<div {...props}>
			{/* One stable wrapper for every layer behind Search. The frame itself
			    keeps its clip and geometry; only this wrapper takes the blur, so
			    the portaled search input/results stay outside and sharp. */}
			<div
				className="ktab-search-frame-content"
				data-search-frame-content="true"
			>
				<BackgroundLayer contained />
				<WeatherRuntime />
				<WeatherAtmosphereOverlay />
				{children}
			</div>
			{/* Recession veil: a constant backdrop-blur whose opacity fades, so the
			   per-frame work is a composite of one cached texture instead of a
			   full-viewport blur re-convolution every frame. */}
			<div className="ktab-search-recede-veil" aria-hidden="true" />
		</div>
	);
}

export function SettingsMotionSidebar() {
	const phase = useSettingsMotionStore((state) => state.phase);
	const pane = useSettingsMotionStore((state) => state.pane);
	const action = useSettingsMotionStore((state) => state.action);
	const [prepared, setPrepared] = useState(false);
	// A custom modal owns its background: Home must not stay focusable or
	// readable to assistive tech while the window is on screen. Inert is
	// removed as the close starts so focus can return to the toolbar trigger.
	useEffect(() => {
		const home = document.querySelector<HTMLElement>("[data-speed-dial-inset]");
		if (!home) return;
		if (phase === "opening" || phase === "open") {
			home.setAttribute("inert", "");
		} else {
			home.removeAttribute("inert");
		}
		return () => home.removeAttribute("inert");
	}, [phase]);
	useEffect(() => {
		if (prepared) return;
		if (phase !== "closed") {
			setPrepared(true);
			return;
		}
		// Do not add Settings to Home's initial render. Prepare it at idle and
		// retain its controls/geometry so opening never has to rebuild them.
		// A press on the gear prepares immediately (intent beats the idle
		// timer): the mount lands during the press, not inside the opening
		// animation's first frames.
		const prepare = () => startTransition(() => setPrepared(true));
		const onIntent = (event: PointerEvent) => {
			const target = event.target;
			if (
				target instanceof Element &&
				target.closest("#settings-trigger")
			) {
				prepare();
			}
		};
		document.addEventListener("pointerdown", onIntent, true);
		if (typeof window.requestIdleCallback === "function") {
			const idle = window.requestIdleCallback(prepare);
			return () => {
				document.removeEventListener("pointerdown", onIntent, true);
				window.cancelIdleCallback(idle);
			};
		}
		const timeout = window.setTimeout(prepare, 1000);
		return () => {
			document.removeEventListener("pointerdown", onIntent, true);
			window.clearTimeout(timeout);
		};
	}, [phase, prepared]);
	const finishOpen = useCallback(
		() => settingsMotionStore.getState().finishOpen(),
		[],
	);
	if (phase === "closed" && !prepared) return null;

	return (
		<SettingsSidebar
			open={isSettingsLayoutOpen(phase)}
			onOpenComplete={finishOpen}
			onClose={() => settingsMotionStore.getState().close()}
			onCloseComplete={() => settingsMotionStore.getState().finishClose()}
			initialPane={pane}
			initialAction={action}
		/>
	);
}
