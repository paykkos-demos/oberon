/**
 * The context-menu store: the single source of truth for the file tree's
 * right-click menu — whether it is open, which rows it acts on, where it is
 * anchored on screen, and which option the keyboard or pointer has landed on.
 *
 * ## Why a store
 *
 * The menu is shared state across three owners: the tree panel that reports the
 * right-click, the view that routes keys and clicks to it, and the menu element
 * itself that renders it. Keeping the open flag, the target rows, the anchor and
 * the highlighted option in one store means every owner reads and writes the
 * same values — there is no second copy to fall out of sync, the same way the
 * selection, focus, and editor state each live in one store.
 *
 * ## What it owns
 *
 * - `open` — whether the menu is showing.
 * - `targetPaths` — the rows the menu acts on: the selection at the moment it
 *   was opened, so a right-click on an unselected row first selects it, and a
 *   right-click inside a multi-selection acts on the whole selection.
 * - `anchor` — the cell the menu is anchored to, the pointer's position at the
 *   moment it opened, so the menu appears at the cursor like Finder and VSCode.
 * - `highlightedIndex` — the option the pointer or keyboard has landed on; the
 *   one Enter or a click will activate.
 *
 * The menu is UI-only for now: activating an option closes the menu, and no
 * action runs yet. The store is built so the options can later grow real
 * behavior without moving any of this state.
 */
import { create } from "zustand";

/**
 * One option in the context menu. The set is fixed — Open, Rename, Delete,
 * Move — and is shown for both a single and a multi-selection, the same four
 * verbs the desktop explorers offer on a row or a range of rows.
 */
export interface ContextMenuItem {
  /** Stable identity of the option, the key actions will one day dispatch on. */
  id: "open" | "rename" | "delete" | "move";
  /** The label the option renders. */
  label: string;
}

/**
 * The options the menu offers, top to bottom. Defined here, next to the state
 * that highlights one of them, so the count the highlight wraps over and the
 * labels the element paints come from one place.
 */
export const CONTEXT_MENU_ITEMS: readonly ContextMenuItem[] = [
  { id: "open", label: "Open" },
  { id: "rename", label: "Rename" },
  { id: "delete", label: "Delete" },
  { id: "move", label: "Move" },
];

/** A point on the terminal's cell grid, where the menu is anchored. */
export interface MenuAnchor {
  x: number;
  y: number;
}

export interface ContextMenuState {
  /** Whether the menu is showing. */
  open: boolean;
  /** The rows the menu acts on: the selection at the moment it was opened. */
  targetPaths: readonly string[];
  /** The cell the menu is anchored to, or null when it is closed. */
  anchor: MenuAnchor | null;
  /** The option the pointer or keyboard has landed on. */
  highlightedIndex: number;
  /**
   * Open the menu over the given rows, anchored at the given cell, with the
   * first option highlighted. The rows are snapshotted here, so later changes to
   * the selection never mutate what an open menu acts on.
   */
  openMenu: (targetPaths: readonly string[], anchor: MenuAnchor) => void;
  /** Close the menu, dropping its target, anchor, and highlight. */
  closeMenu: () => void;
  /**
   * Move the highlight by the given number of options, wrapping at both ends,
   * the way the up and down arrows walk a list. A no-op when there are no
   * options to move between.
   */
  moveHighlight: (delta: number) => void;
  /**
   * Put the highlight on the option at the given index directly, the way a
   * pointer landing on an option does. Clamped into range, so an index past the
   * ends settles on the nearest option.
   */
  setHighlight: (index: number) => void;
  /**
   * Activate the highlighted option. UI-only for now: activating closes the
   * menu, and no action runs yet. The option's identity is read from the
   * highlight, so a future action needs no new state here.
   */
  activate: () => void;
}

/**
 * The context-menu store: whether the menu is open, which rows it acts on, where
 * it is anchored, which option is highlighted, and the actions that change them.
 */
export const useContextMenuStore = create<ContextMenuState>((set, get) => ({
  open: false,
  targetPaths: [],
  anchor: null,
  highlightedIndex: 0,

  openMenu: (targetPaths, anchor) =>
    set({
      open: true,
      targetPaths: [...targetPaths],
      anchor,
      highlightedIndex: 0,
    }),

  closeMenu: () =>
    set({
      open: false,
      targetPaths: [],
      anchor: null,
      highlightedIndex: 0,
    }),

  moveHighlight: (delta) => {
    const count = CONTEXT_MENU_ITEMS.length;
    if (count === 0) return;
    const { highlightedIndex } = get();
    // Wrap at both ends, the way an arrow walks a list: stepping up past the top
    // lands on the bottom, and stepping down past the bottom lands on the top.
    const next = ((highlightedIndex + delta) % count + count) % count;
    set({ highlightedIndex: next });
  },

  setHighlight: (index) => {
    const count = CONTEXT_MENU_ITEMS.length;
    if (count === 0) return;
    const clamped = Math.max(0, Math.min(count - 1, index));
    set({ highlightedIndex: clamped });
  },

  activate: () => {
    // UI-only for now: activating an option closes the menu. The highlighted
    // option's identity is available here for a future action to dispatch on.
    get().closeMenu();
  },
}));

/** Read the menu's open state without subscribing (for non-React callers). */
export function isContextMenuOpen(): boolean {
  return useContextMenuStore.getState().open;
}