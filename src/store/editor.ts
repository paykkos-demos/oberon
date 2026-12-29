/**
 * The editor store: the single source of truth for the code editor's open files —
 * the tabs, the active tab, and each tab's buffer.
 *
 * ## What it owns
 *
 * - The set of open files, as tabs: each tab is one file, keyed by its absolute
 *   path, and carries the buffer (content + filetype) the panel displays and
 *   re-tokenizes.
 * - Which tab is active — the one the editor pane paints.
 *
 * ## Why a Zustand store
 *
 * The buffers are shared state: the view that composes the panel, the tab bar,
 * and the textarea itself all read and write them, and edits arrive outside
 * React's render cycle (on a keystroke). Keeping them in one store means every
 * reader sees the same buffers and there is no second copy to fall out of sync.
 * The store is also the only place a file is read from disk and the only place a
 * buffer is written back, so the two directions of the two-way sync each have a
 * single owner.
 *
 * ## Two-way sync
 *
 * The textarea is the live editor: it holds the buffer the user is typing into,
 * uncontrolled once mounted (its `initialValue` setter is one-shot). The store is
 * the durable mirror: it holds each tab's content and survives the panel
 * unmounting, so a re-mounted editor reads the same, still-current buffers. The
 * sync runs in both directions:
 *
 * - Store → textarea: when the active tab changes, the panel loads the new tab's
 *   content into the textarea, imperatively, via `editBuffer.setText`.
 * - Textarea → store: on every keystroke the panel writes the textarea's text
 *   back into the active tab's buffer, so the store is never behind.
 *
 * Nothing is ever written to disk: the feature is in-memory only. Closing a tab
 * drops its buffer; there is no "save".
 */
import fs from "node:fs";
import path from "node:path";
import { create } from "zustand";
import { findLanguageForFilename } from "ts-syntax-highlighter";

/**
 * One open file: a tab in the editor, and the buffer it displays. The tab is
 * keyed by its absolute path, which is also the key every action takes.
 */
export interface EditorTab {
  /** Absolute path to the file; the key tabs are identified by. */
  path: string;
  /** The file's name, shown on the tab. */
  name: string;
  /**
   * The language the buffer is written in, e.g. "typescript". It selects the
   * grammar the tokenizer parses the buffer with.
   */
  filetype: string;
  /** The buffer's content, as the panel displays and re-tokenizes it. */
  content: string;
}

/**
 * A tab's scroll position, in rows / columns, the same units the textarea's
 * viewport uses. It is the "where the user left off" the panel restores when the
 * tab becomes active again.
 */
export interface ScrollOffset {
  x: number;
  y: number;
}

/**
 * A tab's caret: a zero-based line, and a display-cell column on that line, the
 * same units the textarea's `logicalCursor` and `setCursor` use.
 */
export interface CaretPosition {
  row: number;
  col: number;
}

/**
 * The editor store's state: the open tabs, the active tab, the actions that
 * change them, and each tab's scroll and caret position.
 */
export interface EditorState {
  /** The open files, in the order they were opened. */
  tabs: EditorTab[];
  /** The path of the tab the editor shows, or null when no file is open. */
  activePath: string | null;
  /**
   * Each open tab's scroll position, keyed by its path. A tab's scroll is saved
   * when it is left and restored when it is re-entered, so switching back to a
   * tab returns to where the user left it. Only tabs that are open have an
   * entry; closing a tab drops it, the same way closing drops the buffer.
   */
  scrollOffsets: Record<string, ScrollOffset>;
  /**
   * Each open tab's caret, keyed by its path. Saved, restored and dropped
   * together with the tab's scroll position.
   */
  carets: Record<string, CaretPosition>;
  /** Open a file in a tab and make it active; re-opening an open file activates it. */
  open: (file: string) => void;
  /** Close a tab and activate a neighbour. */
  close: (file: string) => void;
  /**
   * Close every open tab at once, dropping all buffers and positions. Used
   * when the workspace changes: the tabs belong to the folder being left, so they
   * do not travel to the new one.
   */
  closeAll: () => void;
  /** Make an already-open tab active. */
  activate: (file: string) => void;
  /** Replace a tab's content; the panel writes back on every keystroke. */
  setContent: (file: string, content: string) => void;
  /** Record a tab's scroll position; the panel saves the tab it is leaving. */
  setScrollOffset: (file: string, offset: ScrollOffset) => void;
  /** Record a tab's caret; the panel saves the tab it is leaving. */
  setCaret: (file: string, caret: CaretPosition) => void;
}

/**
 * The language a file is written in, guessed from its name. The guess is the
 * language whose extension is the longest match for the name (and a few
 * whole-name special cases like `Dockerfile`); a name with no known extension is
 * plain text.
 */
function filetypeFor(name: string): string {
  return findLanguageForFilename(name)?.id ?? "text";
}

/**
 * Read a file's contents for a new tab. A file that cannot be read — deleted,
 * renamed, or a directory between the click and this read — yields an empty
 * buffer rather than throwing, so a stale click never crashes the editor.
 */
function readTab(file: string): EditorTab {
  let content = "";
  try {
    content = fs.readFileSync(file, "utf8");
  } catch {
    content = "";
  }
  const name = path.basename(file);
  return { path: file, name, filetype: filetypeFor(name), content };
}

/**
 * The editor store: the live, syntax-highlighted buffers the code-editor panel
 * paints. Its state is the open tabs, the active tab, and each tab's scroll and
 * caret position; its actions, `open`, `close`, `activate`, `setContent`,
 * `setScrollOffset`, and `setCaret`, change them.
 *
 * The store reads a file from disk only when it is opened, so a project with a
 * large `node_modules` costs nothing until the user opens a file from it.
 */
export const useEditorStore = create<EditorState>((set) => ({
  tabs: [],
  activePath: null,
  scrollOffsets: {},
  carets: {},

  open: (file) =>
    set((state) => {
      // Already open: just make it active, so re-opening a tab never re-reads the
      // disk or resets the buffer the user has been editing.
      if (state.tabs.some((t) => t.path === file)) {
        return state.activePath === file ? state : { activePath: file };
      }
      return { tabs: [...state.tabs, readTab(file)], activePath: file };
    }),

  close: (file) =>
    set((state) => {
      const idx = state.tabs.findIndex((t) => t.path === file);
      if (idx === -1) return state;
      const tabs = state.tabs.filter((t) => t.path !== file);
      // Activate the tab that takes the closed one's place: the one to its right,
      // or the last one when the closed tab was the last.
      const activePath = tabs.length > 0 ? tabs[Math.min(idx, tabs.length - 1)].path : null;
      // Drop the closed tab's scroll position and caret too, the same way the buffer is
      // dropped: a reopened file starts at the top, not where it was left.
      const { [file]: _scroll, ...scrollOffsets } = state.scrollOffsets;
      const { [file]: _caret, ...carets } = state.carets;
      return { tabs, activePath, scrollOffsets, carets };
    }),

  closeAll: () =>
    set((state) => {
      // Nothing open means nothing to close, and returning the same state object
      // makes zustand skip the notification, so an empty editor never re-renders.
      if (state.tabs.length === 0) return state;
      // Every tab's buffer, scroll position and caret are dropped together: the tabs
      // belong to the folder being left, so none of them travel to the new one.
      return { tabs: [], activePath: null, scrollOffsets: {}, carets: {} };
    }),

  activate: (file) =>
    set((state) => {
      if (!state.tabs.some((t) => t.path === file)) return state;
      return state.activePath === file ? state : { activePath: file };
    }),

  setContent: (file, content) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.path === file);
      // A no-op write changes nothing, and returning the same state object makes
      // zustand skip the notification, so a programmatic load never feeds itself.
      if (!tab || tab.content === content) return state;
      return {
        tabs: state.tabs.map((t) => (t.path === file ? { ...t, content } : t)),
      };
    }),

  setScrollOffset: (file, offset) =>
    set((state) => {
      // A scroll position only matters for a tab that is open; writing one for a
      // closed (or never-opened) path is dropped, the same guard `setContent`
      // applies, so a stale write-back never resurrects a dead tab's scroll.
      if (!state.tabs.some((t) => t.path === file)) return state;
      const current = state.scrollOffsets[file];
      // A no-op write changes nothing, and returning the same state object makes
      // zustand skip the notification, so an unchanged scroll never feeds itself.
      if (current && current.x === offset.x && current.y === offset.y) return state;
      return { scrollOffsets: { ...state.scrollOffsets, [file]: offset } };
    }),

  setCaret: (file, caret) =>
    set((state) => {
      // The same two guards as `setScrollOffset`: closed tabs and no-op writes.
      if (!state.tabs.some((t) => t.path === file)) return state;
      const current = state.carets[file];
      if (current && current.row === caret.row && current.col === caret.col) return state;
      return { carets: { ...state.carets, [file]: caret } };
    }),
}));