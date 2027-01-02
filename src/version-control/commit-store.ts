import { create } from "zustand";
import { NO_HISTORY, recordEdit, takeStep, type EditCarets, type HistoryStep, type RestoredText, type UndoHistory } from "../shared/undo-history";
import type { CommitInfo } from "./commit";

/** The id of the text element, which is also what `restored` calls it. */
export const COMMIT_FIELD_ID = "commit-message";

interface CommitState {
  isOpen: boolean;
  /** Null until git has answered. */
  info: CommitInfo | null;
  text: string;
  history: UndoHistory;
  restored: RestoredText | null;
  isAmend: boolean;
  /** The text from before the message of the last commit took its place. */
  draft: string;
  isCommitting: boolean;
  /** Why the last try failed. */
  error: string | null;
  setText: (text: string, carets: EditCarets) => void;
  stepHistory: (step: HistoryStep) => void;
  clearRestored: () => void;
  setAmend: (isAmend: boolean) => void;
  close: () => void;
}

/** A text that the user did not type. There is nothing to undo in it. */
export const givenText = (text: string) => ({ text, history: NO_HISTORY, restored: { path: COMMIT_FIELD_ID, caret: { row: 0, col: 0 } } });

export const NO_COMMIT = { isOpen: false, info: null, isAmend: false, draft: "", isCommitting: false, error: null, restored: null };

/** The commit window. A message that was not used stays for the next time. */
export const useCommitStore = create<CommitState>((set) => ({
  ...NO_COMMIT,
  text: "",
  history: NO_HISTORY,

  setText: (text, carets) =>
    set((state) => (state.text === text ? state : { text, history: recordEdit(state.history, state.text, text, carets), restored: null, error: null })),

  stepHistory: (step) =>
    set((state) => {
      const result = takeStep(state.history, step, state.text);
      if (!result) return state;
      const { text, history, caret } = result;
      return { text, history, restored: { path: COMMIT_FIELD_ID, caret } };
    }),

  clearRestored: () => set({ restored: null }),

  setAmend: (isAmend) =>
    set(({ info, text, draft }) => {
      const last = info?.last?.message ?? "";
      // A text that was typed stays, in both directions.
      if (isAmend) return { isAmend, error: null, draft: text, ...(text.trim() === "" && givenText(last)) };
      return { isAmend, error: null, ...(text === last && givenText(draft)) };
    }),

  close: () => set(({ isAmend, text, info, draft }) => ({ ...NO_COMMIT, ...(isAmend && text === info?.last?.message && { text: draft, history: NO_HISTORY }) })),
}));
