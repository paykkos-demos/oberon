import { create } from "zustand";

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

export function subscribeRepaint(listener: () => void): () => void {
  return useRepaintStore.subscribe(listener);
}

export function bumpRepaint(): void {
  useRepaintStore.getState().bump();
}

export function useRepaintToken(): void {
  useRepaintStore((s) => s.token);
}
