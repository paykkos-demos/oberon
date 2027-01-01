import path from "node:path";
import { create } from "zustand";
import {
  NO_HISTORY,
  recordEdit,
  takeStep,
  type EditCarets,
  type HistoryStep,
  type RestoredText,
  type UndoHistory,
} from "../shared/undo-history";

/** The id of the text element with the new name, which is also what `restored` calls it. */
export const RENAME_FIELD_ID = "rename-name";

export interface RenameTarget {
  path: string;
  isDirectory: boolean;
}

interface RenameState {
  /** The file or folder that the modal asks about, or null while it is closed. */
  target: RenameTarget | null;
  name: string;
  history: UndoHistory;
  restored: RestoredText | null;
  /** Why the last try failed. */
  error: string | null;
  ask: (target: RenameTarget) => void;
  setName: (name: string, carets: EditCarets) => void;
  stepHistory: (step: HistoryStep) => void;
  clearRestored: () => void;
  fail: (error: string) => void;
  close: () => void;
}

const CLOSED = { target: null, name: "", history: NO_HISTORY, restored: null, error: null };

export const useRenameStore = create<RenameState>((set) => ({
  ...CLOSED,

  // A text field has no line breaks, which a name can have outside of Windows.
  ask: (target) => set({ ...CLOSED, target, name: path.basename(target.path).replace(/[\r\n]/g, "") }),

  setName: (name, carets) =>
    set((state) => ({ name, history: recordEdit(state.history, state.name, name, carets), restored: null, error: null })),

  stepHistory: (step) =>
    set((state) => {
      const result = takeStep(state.history, step, state.name);
      if (!result) return state;
      const { text: name, history, caret } = result;
      return { name, history, restored: { path: RENAME_FIELD_ID, caret }, error: null };
    }),

  clearRestored: () => set({ restored: null }),

  fail: (error) => set({ error }),

  close: () => set(CLOSED),
}));
