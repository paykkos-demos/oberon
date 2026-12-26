/**
 * The menu-bar store: the single source of truth for the app's menu bar —
 * whether the File menu is open, and which option the keyboard or pointer has
 * landed on.
 *
 * ## Why a store
 *
 * The menu's state is shared across three owners: the App's global key handler
 * (which routes arrows, Enter, and Escape to the menu while it is open), the
 * code-tree view (which must know the menu is modal, so its own keys stay put
 * while the dropdown is up), and the menu-bar element itself, which renders it.
 * Keeping the open flag and the highlighted option in one store means every
 * owner reads and writes the same values — there is no second copy to fall out
 * of sync, the same way the selection, focus, and editor state each live in one
 * store.
 *
 * ## What it owns
 *
 * - `open` — whether the dropdown is showing.
 * - `highlightedIndex` — the option the pointer or keyboard has landed on; the
 *   one Enter or a click will activate.
 *
 * The menu is anchored, not anchored to the pointer: its dropdown always opens
 * directly beneath the "File" title, so unlike the context menu it needs no
 * anchor of its own. The options are fixed — the same two the desktop menu bars
 * offer under "File" — and defined here, next to the state that highlights one
 * of them, so the count the highlight wraps over and the labels the element
 * paints come from one place.
 */
import { create } from "zustand";

/** The identity of one menu option, the key the activation dispatches on. */
export type MenuItemId = "open-folder" | "exit";

/**
 * One option in the File menu. The set is fixed — Open Folder, Exit — and the
 * two verbs every menu bar carries: one changes the workspace, one ends the
 * session.
 */
export interface MenuItem {
  /** Stable identity of the option, the key the activation dispatches on. */
  id: MenuItemId;
  /** The label the option renders. */
  label: string;
}

/**
 * The options the File menu offers, top to bottom. Defined here, next to the
 * state that highlights one of them, so the count the highlight wraps over and
 * the labels the element paints come from one place.
 */
export const MENU_ITEMS: readonly MenuItem[] = [
  { id: "open-folder", label: "Open Folder" },
  { id: "exit", label: "Exit" },
];

export interface MenuBarState {
  /** Whether the dropdown is showing. */
  open: boolean;
  /** The option the pointer or keyboard has landed on. */
  highlightedIndex: number;
  /** Open the dropdown with the first option highlighted. */
  openMenu: () => void;
  /** Close the dropdown, dropping its highlight. */
  closeMenu: () => void;
  /** Open the dropdown if it is closed, close it if it is open. */
  toggleMenu: () => void;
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
}

/**
 * The menu-bar store: whether the dropdown is open, which option is highlighted,
 * and the actions that change them. The store is deliberately small — the menu
 * has one fixed set of options and no target to act on, the way the context menu
 * does — so the state is just the open flag and the highlight.
 */
export const useMenuBarStore = create<MenuBarState>((set, get) => ({
  open: false,
  highlightedIndex: 0,

  openMenu: () => set({ open: true, highlightedIndex: 0 }),

  closeMenu: () => set({ open: false, highlightedIndex: 0 }),

  toggleMenu: () => (get().open ? get().closeMenu() : get().openMenu()),

  moveHighlight: (delta) => {
    const count = MENU_ITEMS.length;
    if (count === 0) return;
    const { highlightedIndex } = get();
    // Wrap at both ends, the way an arrow walks a list: stepping up past the top
    // lands on the bottom, and stepping down past the bottom lands on the top.
    const next = ((highlightedIndex + delta) % count + count) % count;
    set({ highlightedIndex: next });
  },

  setHighlight: (index) => {
    const count = MENU_ITEMS.length;
    if (count === 0) return;
    const clamped = Math.max(0, Math.min(count - 1, index));
    set({ highlightedIndex: clamped });
  },
}));

/** Read the menu's open state without subscribing (for non-React callers). */
export function isMenuBarOpen(): boolean {
  return useMenuBarStore.getState().open;
}