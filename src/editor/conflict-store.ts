import { create } from "zustand";

interface ConflictState {
  /** The files that something else has changed, and that the modal asks about. Empty while it is closed. */
  paths: readonly string[];
  ask: (paths: readonly string[]) => void;
  close: () => void;
}

export const useConflictStore = create<ConflictState>((set) => ({
  paths: [],
  ask: (paths) => set({ paths }),
  close: () => set({ paths: [] }),
}));
