import { create } from "zustand";

interface MusicSessionState {
	/** True while a live audible or paused tab backs the music widget. */
	active: boolean;
	setActive: (active: boolean) => void;
}

/** Runtime-only: shared by the player card and the widget strip so a silent
 * "active only" card leaves no empty slot behind. Never persisted. */
export const useMusicSessionStore = create<MusicSessionState>((set) => ({
	active: false,
	setActive: (active) => set({ active }),
}));
