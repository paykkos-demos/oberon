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

/** Stands in for the path of a file, because the input shares `useEditHistory` with the code editor. */
export const PROMPT_PATH = "prompt";

export interface PromptStore {
  text: string;
  history: UndoHistory;
  restored: RestoredText | null;
  setText: (text: string, carets: EditCarets) => void;
  stepHistory: (step: HistoryStep) => void;
  clearRestored: () => void;
  /** Starts with an empty text and nothing to undo. */
  reset: () => void;
}

const EMPTY = { text: "", history: NO_HISTORY, restored: null };

/** The text in the agent's input, and its undo history. */
export const usePromptStore = create<PromptStore>((set) => ({
  ...EMPTY,

  setText: (text, carets) =>
    set((state) => {
      if (state.text === text) return state;
      return { text, history: recordEdit(state.history, state.text, text, carets), restored: null };
    }),

  stepHistory: (step) =>
    set((state) => {
      const result = takeStep(state.history, step, state.text);
      if (!result) return state;
      const { text, history, caret } = result;
      return { text, history, restored: { path: PROMPT_PATH, caret } };
    }),

  clearRestored: () => set({ restored: null }),

  reset: () => set(EMPTY),
}));
