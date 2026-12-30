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
  /** How many characters to select from there. */
  length?: number;
}

export interface EditorState {
  tabs: EditorTab[];
  activePath: string | null;
  /** The tab that closes once another one becomes active. If set, it is the active tab. */
  peekPath: string | null;
  scrollOffsets: Record<string, ScrollOffset>;
  carets: Record<string, CaretPosition>;
  reveal: Reveal | null;
  open: (file: string) => void;
  peek: (file: string) => void;
  keep: (file: string) => void;
  openAt: (file: string, position: TextPosition, length?: number) => void;
  clearReveal: () => void;
  close: (file: string) => void;
  closeAll: () => void;
  activate: (file: string) => void;
  setContent: (file: string, content: string) => void;
  setScrollOffset: (file: string, offset: ScrollOffset) => void;
  setCaret: (file: string, caret: CaretPosition) => void;
}

type TabState = Pick<EditorState, "tabs" | "scrollOffsets" | "carets">;

function withoutTab({ tabs, scrollOffsets, carets }: TabState, file: string): TabState {
  const { [file]: _scroll, ...otherOffsets } = scrollOffsets;
  const { [file]: _caret, ...otherCarets } = carets;
  return { tabs: tabs.filter((t) => t.path !== file), scrollOffsets: otherOffsets, carets: otherCarets };
}

/** Makes a tab active, opening it if needed, and closes the peek tab it replaces. */
function show(state: EditorState, file: string, asPeek: boolean): Partial<EditorState> {
  const { peekPath } = state;
  const next = peekPath === null || peekPath === file ? state : withoutTab(state, peekPath);
  const { scrollOffsets, carets } = next;
  const isOpen = next.tabs.some((t) => t.path === file);
  return {
    tabs: isOpen ? next.tabs : [...next.tabs, readTab(file)],
    scrollOffsets,
    carets,
    activePath: file,
    peekPath: asPeek && !isOpen ? file : null,
  };
}

export const useEditorStore = create<EditorState>((set, get) => ({
  tabs: [],
  activePath: null,
  peekPath: null,
  scrollOffsets: {},
  carets: {},
  reveal: null,

  open: (file) => set((state) => show(state, file, false)),

  peek: (file) => set((state) => (state.activePath === file ? state : show(state, file, true))),

  keep: (file) => set((state) => (state.peekPath === file ? { peekPath: null } : state)),

  openAt: (file, position, length) => {
    get().peek(file);
    set({ reveal: { path: file, position, length } });
  },

  clearReveal: () => set({ reveal: null }),

  close: (file) =>
    set((state) => {
      const idx = state.tabs.findIndex((t) => t.path === file);
      if (idx === -1) return state;
      const rest = withoutTab(state, file);
      const activePath = rest.tabs.length > 0 ? rest.tabs[Math.min(idx, rest.tabs.length - 1)].path : null;
      return { ...rest, activePath, peekPath: null };
    }),

  closeAll: () =>
    set((state) => {
      if (state.tabs.length === 0) return state;
      return { tabs: [], activePath: null, peekPath: null, scrollOffsets: {}, carets: {}, reveal: null };
    }),

  activate: (file) =>
    set((state) => {
      if (!state.tabs.some((t) => t.path === file)) return state;
      return state.activePath === file ? state : show(state, file, false);
    }),

  setContent: (file, content) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.path === file);
      if (!tab || tab.content === content) return state;
      // The text element reports its text once after loading, with plain line breaks. That is no edit.
      const isEdit = content !== tab.content.replace(/\r\n?/g, "\n");
      return {
        tabs: state.tabs.map((t) => (t.path === file ? { ...t, content } : t)),
        peekPath: isEdit && state.peekPath === file ? null : state.peekPath,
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
