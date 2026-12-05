import { create } from "zustand";

/**
 * Session-only widget drag flag. The clock-row drop zone watches it so it can
 * appear while a shelf drag is live and disappear the moment the gesture
 * ends — never persisted, never rendered outside a drag.
 */
interface WidgetDragState {
	active: boolean;
	setActive: (active: boolean) => void;
}

export const useWidgetDragStore = create<WidgetDragState>()((set) => ({
	active: false,
	setActive: (active) => set({ active }),
}));
