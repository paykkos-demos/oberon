import { create } from "zustand";
import type { FileChange } from "./parse-status";

interface RevertState {
  /** What the modal asks about. Empty while it is closed. */
  changes: readonly FileChange[];
  isReverting: boolean;
}

export const NO_REVERT: RevertState = { changes: [], isReverting: false };

export const useRevertStore = create<RevertState>(() => NO_REVERT);
