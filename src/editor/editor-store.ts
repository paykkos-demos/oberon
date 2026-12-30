import { create } from "zustand";
import type { TextPosition } from "../language/find-definition";
import { readTab, type EditorTab } from "./editor-tab";

export interface ScrollOffset {
  x: number;
  y: number;
}

export interface CaretPosition {
  row: number;
  col: number;
}

export interface Reveal {
  path: string;
  position: TextPosition;
}

export interface EditorState {
  tabs: EditorTab[];
  activePath: string | null;
  scrollOffsets: Record<string, ScrollOffset>;
  carets: Record<string, CaretPosition>;
  reveal: Reveal | null;
  open: (file: string) => void;
  openAt: (file: string, position: TextPosition) => void;
  clearReveal: () => void;
  close: (file: string) => void;
  closeAll: () => void;
  activate: (file: string) => void;
  setContent: (file: string, content: string) => void;
  setScrollOffset: (file: string, offset: ScrollOffset) => void;
  setCaret: (file: string, caret: CaretPosition) => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  tabs: [],
  activePath: null,
  scrollOffsets: {},
  carets: {},
  reveal: null,

  open: (file) =>
    set((state) => {
      if (state.tabs.some((t) => t.path === file)) {
        return state.activePath === file ? state : { activePath: file };
      }
      return { tabs: [...state.tabs, readTab(file)], activePath: file };
    }),

  openAt: (file, position) => {
    get().open(file);
    set({ reveal: { path: file, position } });
  },

  clearReveal: () => set({ reveal: null }),

  close: (file) =>
    set((state) => {
      const idx = state.tabs.findIndex((t) => t.path === file);
      if (idx === -1) return state;
      const tabs = state.tabs.filter((t) => t.path !== file);
      const activePath = tabs.length > 0 ? tabs[Math.min(idx, tabs.length - 1)].path : null;
      const { [file]: _scroll, ...scrollOffsets } = state.scrollOffsets;
      const { [file]: _caret, ...carets } = state.carets;
      return { tabs, activePath, scrollOffsets, carets };
    }),

  closeAll: () =>
    set((state) => {
      if (state.tabs.length === 0) return state;
      return { tabs: [], activePath: null, scrollOffsets: {}, carets: {}, reveal: null };
    }),

  activate: (file) =>
    set((state) => {
      if (!state.tabs.some((t) => t.path === file)) return state;
      return state.activePath === file ? state : { activePath: file };
    }),

  setContent: (file, content) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.path === file);
      if (!tab || tab.content === content) return state;
      return {
        tabs: state.tabs.map((t) => (t.path === file ? { ...t, content } : t)),
      };
    }),

  setScrollOffset: (file, offset) =>
    set((state) => {
      if (!state.tabs.some((t) => t.path === file)) return state;
      const current = state.scrollOffsets[file];
      if (current && current.x === offset.x && current.y === offset.y) return state;
      return { scrollOffsets: { ...state.scrollOffsets, [file]: offset } };
    }),

  setCaret: (file, caret) =>
    set((state) => {
      if (!state.tabs.some((t) => t.path === file)) return state;
      const current = state.carets[file];
      if (current && current.row === caret.row && current.col === caret.col) return state;
      return { carets: { ...state.carets, [file]: caret } };
    }),
}));
