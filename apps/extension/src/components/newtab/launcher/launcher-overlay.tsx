import { DURATION, EASE } from "@ktab/ui/lib/motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { useLaunchpadStore } from "../../../stores/launchpad-store";
import { useSettingsMotionStore } from "../../../stores/settings-motion-store";
import { useSetupStore } from "../../../stores/setup-store";
import { LaunchpadView } from "./launchpad-view";

interface LauncherOverlayProps {
	/** Full navigation into a folder (navigate behavior / Open folder). */
	onNavigateFolder: (id: string) => void;
	/** Open Settings at a pane (the ellipsis menu's Settings entry). */
	onOpenSettings: (pane: "appearance") => void;
}

/**
 * The Launchpad surface: presented over the dashboard in the setting's
 * presentation (full screen over the wallpaper, or the floating window
 * panel), dismissed back to the normal newtab by Esc or a backdrop
 * click. Mounted once in App outside the grid/pager trees (like the
 * expanded-folder panel) and BEFORE it, so a folder expanding from
 * inside the Launchpad paints above it on the shared popover layer.
 *
 * Perf: neither presentation adds a full-screen backdrop-filter capture.
 * Full screen rides the wallpaper blur the newtab already paints (the
 * veil is a plain opacity dim); window mode bounds its glass blur to
 * the panel surface itself.
 */
export function LauncherOverlay({
	onNavigateFolder,
	onOpenSettings,
}: LauncherOverlayProps) {
	const open = useLaunchpadStore((s) => s.open);
	const close = useLaunchpadStore((s) => s.close);
	const setContextFolderId = useLaunchpadStore((s) => s.setContextFolderId);
	const presentation = useSetupStore((s) => s.settings.launchpadPresentation);
	// While Settings is open the sidebar owns the screen; the Launchpad
	// session stays mounted underneath and reappears when it closes.
	const settingsOpen = useSettingsMotionStore((s) => s.phase === "open");
	const reduceMotion = useReducedMotion() ?? false;
	const returnFocusRef = useRef<HTMLElement | null>(null);

	const presented = open && !settingsOpen;

	// Esc closes the Launchpad before anything underneath answers it.
	// Inline rename keeps its own Esc (any non-Launchpad editable), and
	// an open ellipsis menu keeps its own (the menu handles the key).
	useEffect(() => {
		if (!presented) return;
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			const target = event.target;
			if (target instanceof HTMLElement) {
				if (target.closest('[role="menu"]')) return;
				if (
					target.closest('input, textarea, select, [contenteditable="true"]') &&
					!target.hasAttribute("data-launchpad-search")
				) {
					return;
				}
			}
			event.preventDefault();
			event.stopPropagation();
			close();
		}
		window.addEventListener("keydown", onKeyDown, { capture: true });
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [presented, close]);

	// Focus lands in the search field on open (type-to-filter, like
	// macOS) and returns to the invoking control on close.
	useEffect(() => {
		if (presented) {
			const active = document.activeElement;
			if (active instanceof HTMLElement && !returnFocusRef.current) {
				returnFocusRef.current = active;
			}
			const search = document.querySelector<HTMLElement>(
				"[data-launchpad-search]",
			);
			search?.focus({ preventScroll: true });
			return;
		}
		const target = returnFocusRef.current;
		returnFocusRef.current = null;
		if (target?.isConnected) target.focus({ preventScroll: true });
	}, [presented]);

	// A presented context folder that disappears under the surface
	// (delete, sync) falls back to the dashboard's active folder
	// instead of stranding the grid on a ghost.
	const contextFolderId = useLaunchpadStore((s) => s.contextFolderId);
	const folders = useSetupStore((s) => s.folders);
	const activeFolderId = useSetupStore((s) => s.activeFolderId);
	useEffect(() => {
		if (!open || !contextFolderId) return;
		if (!folders.some((folder) => folder.id === contextFolderId)) {
			setContextFolderId(activeFolderId);
		}
	}, [open, contextFolderId, folders, activeFolderId, setContextFolderId]);

	return (
		<AnimatePresence>
			{presented && (
				<motion.div
					key="launchpad"
					className="fixed inset-0 z-[var(--speed-dial-layer-popover)]"
					role="dialog"
					aria-modal="true"
					aria-label="Launchpad"
					data-launchpad="true"
					data-launchpad-presentation={presentation}
					initial={false}
					onClick={(event) => {
						// Backdrop clicks dismiss (window mode reaches the
						// veil directly; full screen reaches it through the
						// grid's empty gaps). Tile clicks never land here.
						const target = event.target;
						if (!(target instanceof HTMLElement)) return;
						if (target.hasAttribute("data-launchpad-backdrop")) {
							close();
							return;
						}
						if (
							presentation === "fullscreen" &&
							target.closest("[data-launchpad-view]") &&
							!target.closest('a, button, input, form, [role="menu"]')
						) {
							close();
						}
					}}
				>
					{/* The veil: opacity-only motion over the dashboard.
					    No backdrop blur here — full screen reuses the
					    wallpaper's own blur layer, window mode blurs
					    only inside its panel. */}
					<motion.div
						className="absolute inset-0 bg-neutral-950/30 dark:bg-black/45"
						aria-hidden="true"
						data-launchpad-backdrop="true"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{
							duration: reduceMotion ? DURATION.instant : DURATION.navigation,
							ease: EASE.out,
						}}
					/>
					<motion.div
						className={
							presentation === "window"
								? "pointer-events-none absolute inset-0 flex items-center justify-center p-4"
								: "absolute inset-0"
						}
						initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.97 }}
						animate={{ opacity: 1, scale: 1 }}
						exit={{
							opacity: 0,
							scale: reduceMotion ? 1 : 0.98,
							transition: {
								duration: reduceMotion ? DURATION.instant : DURATION.control,
								ease: EASE.out,
							},
						}}
						transition={{
							duration: reduceMotion ? DURATION.instant : DURATION.navigation,
							ease: EASE.out,
						}}
					>
						<div
							className={
								presentation === "window"
									? "pointer-events-auto flex max-h-full w-full max-w-[min(94vw,1120px)] flex-col items-center"
									: "h-full"
							}
						>
							<LaunchpadView
								onNavigateFolder={onNavigateFolder}
								onOpenSettings={onOpenSettings}
							/>
						</div>
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
