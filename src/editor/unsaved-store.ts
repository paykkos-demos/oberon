import { create } from "zustand";

/** What would discard the unsaved changes. */
export type LeaveReason = "exit" | "close tab" | "open folder";

interface UnsavedState {
  /** The question of the open modal, or null while it is closed. */
  question: { reason: LeaveReason; paths: readonly string[]; proceed: () => void } | null;
  /** Why the last try to save failed. */
  error: string | null;
  ask: (reason: LeaveReason, paths: readonly string[], proceed: () => void) => void;
  fail: (error: string) => void;
  close: () => void;
}

/** The files that would lose their changes, and what comes after the answer. */
export const useUnsavedStore = create<UnsavedState>((set) => ({
  question: null,
  error: null,
  ask: (reason, paths, proceed) => set({ question: { reason, paths, proceed }, error: null }),
  fail: (error) => set({ error }),
  close: () => set({ question: null, error: null }),
}));
