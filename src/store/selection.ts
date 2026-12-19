/**
 * The selection store: the single source of truth for which file-tree rows are
 * selected, which row the cursor is on, and the anchor a range selection extends
 * from.
 *
 * ## Cursor and selection are two separate concepts
 *
 * The store owns two orthogonal ideas about the rows, the same way the desktop
 * explorers do:
 *
 * - The **cursor** (`cursorPath`) is the row the keyboard is on — the "active"
 *   row the next key acts on. It is painted on the accent tone, a channel of its
 *   own, so it reads differently from a selection even when both land on the same
 *   row. The cursor is the last row a mouse or keyboard action landed on: a click,
 *   a toggle, or an arrow key all move it, and it never moves on its own.
 * - The **selection** (`selectedPaths`) is the set of marked rows. It is painted on
 *   the raised hover surface, the selection's own highlight. A row's membership
 *   changes only through an explicit action — a toggle, a range, or select-all —
 *   never as a side effect of moving the cursor.
 *
 * Keeping the two separate is what lets the keyboard model work without modifier
 * keys: the arrows move the cursor and leave the selection alone, while Space, the
 * range key, and select-all act on the selection. The mouse keeps the same model —
 * a plain click selects, a shift+click extends, a ctrl+click toggles — so the two
 * input devices drive one shared state.
 *
 * ## The anchor
 *
 * The **anchor** (`anchorPath`) is the row a range selection grows from. A range
 * extends from the anchor to the target row, the way Finder and VSCode do, so the
 * anchor never moves while the range is being extended. It is set by the last
 * direct row action — a plain click, a toggle, or the row a range starts from — so
 * the anchor is always the last row a direct action landed on.
 *
 * ## Why a store
 *
 * Selection is shared state: the view renders the tree and decides what a click or
 * a key means, and the rows report their interaction upward, so the selection and
 * the cursor live in one store that both read and write. Keeping them in one store
 * means the view and the panel read and write the same set — there is no second
 * copy to fall out of sync.
 *
 * The store does not prune paths that stop being visible: a selected entry whose
 * directory was collapsed, or that was renamed, stays selected until the selection
 * changes, the same way the desktop explorers keep a selection alive across a
 * folder's collapse. A cursor on a path that is no longer visible simply has no row
 * to act on until the navigation moves it to a visible one.
 */
import { create } from "zustand";

export interface SelectionState {
  /** The absolute paths of the selected entries. */
  selectedPaths: ReadonlySet<string>;
  /**
   * The row the last direct action landed on, or null when there is no cursor —
   * before the first interaction, or after the row it was on stopped being
   * visible.
   */
  cursorPath: string | null;
  /** The row a range selection extends from, or null when nothing is selected. */
  anchorPath: string | null;
  /** Select exactly one row, and make it both the range anchor and the cursor. */
  select: (path: string) => void;
  /**
   * Extend the selection from the anchor to the target row, as the range between
   * them in the given visible order, and make the target row the cursor. A row
   * that is no longer visible — its directory was collapsed, or it was renamed —
   * leaves the range with nothing to grow over, so the target row simply becomes
   * the whole selection.
   */
  extend: (path: string, visibleOrder: readonly string[]) => void;
  /**
   * Toggle the row's membership in the selection: remove it if selected, add it if
   * not, leaving every other selected row alone. The toggled row becomes the range
   * anchor and the cursor, the same way a plain click does — the action landed on
   * that row, so that row is what the selection is based on until the next range
   * action.
   */
  toggle: (path: string) => void;
  /** Drop the selection entirely, leaving the cursor where it is. */
  clear: () => void;
  /**
   * Move the cursor by the given number of rows in the visible order, clamped at
   * the ends, and leave the selection alone: moving the cursor never marks or
   * unmarks a row. A cursor that is no longer visible (or absent) is treated as
   * being at the top, so moving down lands on the first visible row and moving up
   * on the last.
   */
  moveCursor: (delta: number, visibleOrder: readonly string[]) => void;
  /**
   * Place the cursor on a row by absolute identity, leaving the selection alone:
   * the row a jump (Home, End) lands on, however far it is from the row the
   * cursor was on. Unlike `moveCursor`, which moves relative to the cursor and so
   * has no answer when the cursor's row is no longer visible, this names the row
   * directly and never depends on where the cursor was.
   */
  setCursor: (path: string) => void;
  /** Mark every visible row, leaving the anchor and the cursor where they are. */
  selectAll: (visibleOrder: readonly string[]) => void;
}

/**
 * The selection store: the selected paths, the cursor, the range anchor, and the
 * actions that change them.
 */
export const useSelectionStore = create<SelectionState>((set, get) => ({
  selectedPaths: new Set<string>(),
  cursorPath: null,
  anchorPath: null,

  select: (path) =>
    set({ selectedPaths: new Set([path]), anchorPath: path, cursorPath: path }),

  extend: (path, visibleOrder) => {
    const { anchorPath } = get();
    const from = anchorPath === null ? -1 : visibleOrder.indexOf(anchorPath);
    const to = visibleOrder.indexOf(path);

    // The anchor or the target row is no longer visible: the range has nothing to
    // grow over, so fall back to selecting just the target row.
    if (from === -1 || to === -1) {
      set({
        selectedPaths: new Set([path]),
        anchorPath: path,
        cursorPath: path,
      });
      return;
    }

    const [lo, hi] = from <= to ? [from, to] : [to, from];
    set({
      selectedPaths: new Set(visibleOrder.slice(lo, hi + 1)),
      cursorPath: path,
    });
  },

  toggle: (path) => {
    const next = new Set(get().selectedPaths);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    set({ selectedPaths: next, anchorPath: path, cursorPath: path });
  },

  clear: () => set({ selectedPaths: new Set<string>(), anchorPath: null }),

  moveCursor: (delta, visibleOrder) => {
    if (visibleOrder.length === 0) return;
    const { cursorPath } = get();
    const current = cursorPath === null ? -1 : visibleOrder.indexOf(cursorPath);

    // A cursor that is absent or no longer visible sits "above" the list, so moving
    // down lands on the first row and moving up on the last.
    let next: number;
    if (current === -1) next = delta > 0 ? 0 : visibleOrder.length - 1;
    else next = Math.max(0, Math.min(visibleOrder.length - 1, current + delta));

    set({ cursorPath: visibleOrder[next] });
  },

  setCursor: (path) => set({ cursorPath: path }),

  selectAll: (visibleOrder) =>
    set({ selectedPaths: new Set(visibleOrder) }),
}));

/** Read the selected paths without subscribing (for non-React callers, if any). */
export function getSelection(): ReadonlySet<string> {
  return useSelectionStore.getState().selectedPaths;
}

/** Read the cursor row without subscribing (for non-React callers, if any). */
export function getCursor(): string | null {
  return useSelectionStore.getState().cursorPath;
}