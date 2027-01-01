import { create } from "zustand";
import { clampHighlight, wrapHighlight } from "./highlight";
import type { MenuEntry } from "./menu-width";

/** The menu of files and folders. Only name keys here that already work in the file tree. */
const FILE_MENU_ITEMS: readonly MenuEntry[] = [
  { id: "open", label: "Open", keys: "Enter" },
  { id: "rename", label: "Rename" },
  { id: "delete", label: "Delete" },
  { id: "move", label: "Move" },
];

export interface MenuAnchor {
  x: number;
  y: number;
}

interface FileMenuOptions {
  /** The ids of entries that do not apply to the targets. */
  hidden?: readonly string[];
  run?: (id: string) => void;
}

export interface ContextMenuState {
  open: boolean;
  items: readonly MenuEntry[];
  /** The files and folders of the menu. Empty in the menu of a text. */
  targetPaths: readonly string[];
  anchor: MenuAnchor | null;
  highlightedIndex: number;
  openMenu: (targetPaths: readonly string[], anchor: MenuAnchor, options?: FileMenuOptions) => void;
  /** Opens a menu with other entries. `run` gets the id of the chosen one. */
  openMenuWith: <Item extends MenuEntry>(items: readonly Item[], anchor: MenuAnchor, run: (id: Item["id"]) => void) => void;
  run: ((id: string) => void) | null;
  closeMenu: () => void;
  moveHighlight: (delta: number) => void;
  setHighlight: (index: number) => void;
  /** Uses the highlighted entry, or the one with the id. */
  activate: (id?: string) => void;
}

const CLOSED = { open: false, items: FILE_MENU_ITEMS, targetPaths: [], anchor: null, highlightedIndex: 0, run: null };

export const useContextMenuStore = create<ContextMenuState>((set, get) => ({
  ...CLOSED,

  openMenu: (targetPaths, anchor, { hidden = [], run } = {}) => {
    const items = FILE_MENU_ITEMS.filter((item) => !hidden.includes(item.id));
    set({ ...CLOSED, open: true, items, targetPaths: [...targetPaths], anchor, run: run ?? null });
  },

  openMenuWith: (items, anchor, run) => set({ ...CLOSED, open: true, items, anchor, run }),

  closeMenu: () => set(CLOSED),

  moveHighlight: (delta) =>
    set(({ highlightedIndex, items }) => ({ highlightedIndex: wrapHighlight(highlightedIndex + delta, items.length) })),

  setHighlight: (index) => set(({ items }) => ({ highlightedIndex: clampHighlight(index, items.length) })),

  activate: (id) => {
    const { items, highlightedIndex, run, closeMenu } = get();
    closeMenu();
    run?.(id ?? items[highlightedIndex].id);
  },
}));
