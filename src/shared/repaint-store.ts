import { create } from "zustand";
import { useBrightness } from "./overlay-store";

export interface RepaintState {
  token: number;
  bump: () => void;
}

export const useRepaintStore = create<RepaintState>((set) => ({
  token: 0,
  bump: () => set((s) => ({ token: s.token + 1 })),
}));

export function getRepaintToken(): number {
  return useRepaintStore.getState().token;
}

export function bumpRepaint(): void {
  useRepaintStore.getState().bump();
}

/** Renders the component again whenever its icons have to be drawn again. */
export function useRepaintToken(): void {
  useBrightness();
  useRepaintStore((s) => s.token);
}
