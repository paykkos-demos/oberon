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

export interface NameState<Target> {
  /** What the modal asks about, or null while it is closed. */
  target: Target | null;
  name: string;
  history: UndoHistory;
  restored: RestoredText | null;
  /** Why the last try failed. */
  error: string | null;
  ask: (target: Target) => void;
  setName: (name: string, carets: EditCarets) => void;
  stepHistory: (step: HistoryStep) => void;
  clearRestored: () => void;
  fail: (error: string) => void;
  close: () => void;
}

const CLOSED = { target: null, name: "", history: NO_HISTORY, restored: null, error: null };

/** The store of a modal that asks for a name. `fieldId` is the id of its text element, which is also what `restored` calls it. */
export const createNameStore = <Target>(fieldId: string, firstName: (target: Target) => string) =>
  create<NameState<Target>>((set) => ({
    ...CLOSED,

    ask: (target) => set({ ...CLOSED, target, name: firstName(target) }),

    setName: (name, carets) =>
      set((state) => ({ name, history: recordEdit(state.history, state.name, name, carets), restored: null, error: null })),

    stepHistory: (step) =>
      set((state) => {
        const result = takeStep(state.history, step, state.name);
        if (!result) return state;
        const { text: name, history, caret } = result;
        return { name, history, restored: { path: fieldId, caret }, error: null };
      }),

    clearRestored: () => set({ restored: null }),

    fail: (error) => set({ error }),

    close: () => set(CLOSED),
  }));
