import type { KeyEvent } from "@opentui/core";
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
import { NO_SEARCH, type SearchOptions } from "./search-options";

export type SearchFieldId = "query" | "include" | "exclude";

/** The id of the text element of a field. */
export const searchFieldId = (field: SearchFieldId) => `search-${field}`;

export interface SearchStore {
  options: SearchOptions;
  /** The undo history of each field that was edited. */
  histories: Partial<Record<SearchFieldId, UndoHistory>>;
  restored: RestoredText | null;
  /** Counts up to search again with the same options. */
  run: number;
  areDetailsOpen: boolean;
  /** The field that gets the keys while the panel has focus. */
  activeField: SearchFieldId;
  /** The files whose results are hidden. */
  collapsed: ReadonlySet<string>;
  /** The result that was opened last. */
  openedKey: string | null;
  setOptions: (options: Partial<SearchOptions>) => void;
  setField: (field: SearchFieldId, text: string, carets: EditCarets) => void;
  /** Undoes or redoes an edit of the active field. */
  stepHistory: (step: HistoryStep) => void;
  clearRestored: () => void;
  searchAgain: () => void;
  toggleDetails: () => void;
  activateField: (field: SearchFieldId) => void;
  toggleFile: (path: string) => void;
  setCollapsed: (paths: string[]) => void;
}

const NEW_RESULTS = { collapsed: new Set<string>(), openedKey: null };

export const NEW_SEARCH = {
  options: NO_SEARCH,
  histories: {},
  restored: null,
  run: 0,
  areDetailsOpen: false,
  activeField: "query" as SearchFieldId,
  ...NEW_RESULTS,
};

export const useSearchStore = create<SearchStore>((set) => ({
  ...NEW_SEARCH,

  setOptions: (options) => set((state) => ({ options: { ...state.options, ...options }, ...NEW_RESULTS })),

  setField: (field, text, carets) =>
    set(({ options, histories }) => ({
      options: { ...options, [field]: text },
      histories: { ...histories, [field]: recordEdit(histories[field] ?? NO_HISTORY, options[field], text, carets) },
      restored: null,
      ...NEW_RESULTS,
    })),

  stepHistory: (step) =>
    set((state) => {
      const { options, histories, activeField } = state;
      const result = takeStep(histories[activeField] ?? NO_HISTORY, step, options[activeField]);
      if (!result) return state;
      return {
        options: { ...options, [activeField]: result.text },
        histories: { ...histories, [activeField]: result.history },
        restored: { path: activeField, caret: result.caret },
        ...NEW_RESULTS,
      };
    }),

  clearRestored: () => set({ restored: null }),

  searchAgain: () => set(({ run }) => ({ run: run + 1, ...NEW_RESULTS })),

  toggleDetails: () =>
    set(({ areDetailsOpen }) => ({
      areDetailsOpen: !areDetailsOpen,
      activeField: areDetailsOpen ? "query" : "include",
    })),

  activateField: (activeField) => set({ activeField }),

  toggleFile: (path) =>
    set((state) => {
      const collapsed = new Set(state.collapsed);
      if (!collapsed.delete(path)) collapsed.add(path);
      return { collapsed };
    }),

  setCollapsed: (paths) => set({ collapsed: new Set(paths) }),
}));

/** Handles the keys that do not belong to the text fields. */
export function handleSearchKey(key: KeyEvent): boolean {
  const { areDetailsOpen, activeField, activateField, searchAgain } = useSearchStore.getState();
  if (key.name === "return") {
    searchAgain();
    return true;
  }
  if (key.name !== "tab") return false;
  const fields: SearchFieldId[] = areDetailsOpen ? ["query", "include", "exclude"] : ["query"];
  const next = fields.indexOf(activeField) + (key.shift ? -1 : 1);
  activateField(fields[(next + fields.length) % fields.length]);
  return true;
}
