import { create } from "zustand";
import type { Fold } from "../highlighting/find-folds";
import type { TextPosition } from "../language/find-definition";
import { changeTabPath, type ChangeSource } from "../changes/change-tab";
import type { FileDiff } from "../changes/file-diff";
import { changeTab, readTab, type EditorTab } from "./editor-tab";
import type { FileText } from "./file-text";
import { DEFAULT_PICTURE, isSvgFile, type PictureSettings } from "../pictures/picture-files";
import {
  NO_HISTORY,
  recordEdit,
  takeStep,
  type CaretPosition,
  type EditCarets,
  type HistoryStep,
  type RestoredText,
} from "../shared/undo-history";

export interface ScrollOffset {
  x: number;
  y: number;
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
  /** The blocks that are folded, by path. */
  folds: Record<string, readonly Fold[]>;
  reveal: Reveal | null;
  restored: RestoredText | null;
  open: (file: string) => void;
  peek: (file: string) => void;
  /** Opens a tab with the changes of a file, beside the regular tab that the file may have. */
  openChanges: (source: ChangeSource) => void;
  peekChanges: (source: ChangeSource) => void;
  setDiff: (tab: string, diff: FileDiff) => void;
  keep: (file: string) => void;
  openAt: (file: string, position: TextPosition, length?: number) => void;
  clearReveal: () => void;
  close: (file: string) => void;
  closeAll: () => void;
  activate: (file: string) => void;
  setContent: (file: string, content: string, carets: EditCarets) => void;
  /** After the file was written. */
  setSaved: (file: string, disk: FileText) => void;
  /** Undoes or redoes an edit of the active tab. */
  stepHistory: (step: HistoryStep) => void;
  clearRestored: () => void;
  setScrollOffset: (file: string, offset: ScrollOffset) => void;
  setCaret: (file: string, caret: CaretPosition) => void;
  setFolds: (file: string, folds: readonly Fold[]) => void;
  setPicture: (file: string, settings: Partial<PictureSettings>) => void;
}

type TabState = Pick<EditorState, "tabs" | "scrollOffsets" | "carets" | "folds">;

function withoutTab({ tabs, scrollOffsets, carets, folds }: TabState, file: string): TabState {
  const { [file]: _scroll, ...otherOffsets } = scrollOffsets;
  const { [file]: _caret, ...otherCarets } = carets;
  const { [file]: _folds, ...otherFolds } = folds;
  return { tabs: tabs.filter((t) => t.path !== file), scrollOffsets: otherOffsets, carets: otherCarets, folds: otherFolds };
}

/** Makes a tab active, opening it if needed, and closes the peek tab it replaces. */
function show(state: EditorState, file: string, asPeek: boolean, read = () => readTab(file)): Partial<EditorState> {
  const { peekPath } = state;
  const next = peekPath === null || peekPath === file ? state : withoutTab(state, peekPath);
  const { scrollOffsets, carets, folds } = next;
  const isOpen = next.tabs.some((t) => t.path === file);
  return {
    tabs: isOpen ? next.tabs : [...next.tabs, read()],
    scrollOffsets,
    carets,
    folds,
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
  folds: {},
  reveal: null,
  restored: null,

  open: (file) => set((state) => show(state, file, false)),

  peek: (file) => set((state) => (state.activePath === file ? state : show(state, file, true))),

  openChanges: (source) => set((state) => show(state, changeTabPath(source), false, () => changeTab(source))),

  peekChanges: (source) =>
    set((state) => {
      const tab = changeTabPath(source);
      return state.activePath === tab ? state : show(state, tab, true, () => changeTab(source));
    }),

  setDiff: (path, diff) =>
    set((state) => {
      const tab = state.tabs.find((each) => each.path === path);
      if (!tab?.changes || Bun.deepEquals(tab.changes.diff, diff)) return state;
      const changes = { ...tab.changes, diff };
      return { tabs: state.tabs.map((each) => (each === tab ? { ...each, changes } : each)) };
    }),

  keep: (file) => set((state) => (state.peekPath === file ? { peekPath: null } : state)),

  openAt: (file, position, length) => {
    get().peek(file);
    // The position is one in the text, also in an SVG.
    if (isSvgFile(file)) get().setPicture(file, { showsText: true });
    set({ reveal: { path: file, position, length } });
  },

  clearReveal: () => set({ reveal: null }),

  close: (file) =>
    set((state) => {
      const idx = state.tabs.findIndex((t) => t.path === file);
      if (idx === -1) return state;
      const rest = withoutTab(state, file);
      const activePath = rest.tabs.length > 0 ? rest.tabs[Math.min(idx, rest.tabs.length - 1)].path : null;
      return { ...rest, activePath, peekPath: null, restored: null };
    }),

  closeAll: () =>
    set((state) => {
      if (state.tabs.length === 0) return state;
      return { tabs: [], activePath: null, peekPath: null, scrollOffsets: {}, carets: {}, folds: {}, reveal: null, restored: null };
    }),

  activate: (file) =>
    set((state) => {
      if (!state.tabs.some((t) => t.path === file)) return state;
      return state.activePath === file ? state : show(state, file, false);
    }),

  setContent: (file, content, carets) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.path === file);
      if (!tab || tab.content === content) return state;
      const history = recordEdit(tab.history ?? NO_HISTORY, tab.content, content, carets);
      return {
        tabs: state.tabs.map((t) => (t === tab ? { ...t, content, history } : t)),
        peekPath: state.peekPath === file ? null : state.peekPath,
        restored: null,
      };
    }),

  setSaved: (file, disk) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => {
        if (tab.path !== file) return tab;
        // The next edit starts a new step, so that undo can come back to the saved text.
        return { ...tab, disk, history: tab.history && { ...tab.history, isOpen: false } };
      }),
    })),

  stepHistory: (step) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.path === state.activePath);
      const result = tab && takeStep(tab.history ?? NO_HISTORY, step, tab.content);
      if (!result) return state;
      const { text: content, history, caret } = result;
      return {
        tabs: state.tabs.map((t) => (t === tab ? { ...t, content, history } : t)),
        restored: { path: tab.path, caret },
      };
    }),

  clearRestored: () => set({ restored: null }),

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

  setFolds: (file, folds) =>
    set((state) => (state.tabs.some((t) => t.path === file) ? { folds: { ...state.folds, [file]: folds } } : state)),

  setPicture: (file, settings) =>
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.path === file ? { ...tab, picture: { ...(tab.picture ?? DEFAULT_PICTURE), ...settings } } : tab,
      ),
    })),
}));
