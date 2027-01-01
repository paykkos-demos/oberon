import { create } from "zustand";
import { clampHighlight, wrapHighlight } from "./highlight";
import type { MenuEntry } from "./menu-width";

/** The menu of files and folders. Only name keys here that already work in the file tree. */
const FILE_MENU_ITEMS: readonly MenuEntry[] = [
  { id: "open", label: "Open", keys: "Enter" },
  {
    id: "new",
    label: "New",
    children: [
      { id: "new-file", label: "File" },
      { id: "new-folder", label: "Folder" },
    ],
  },
  { id: "rename", label: "Rename" },
  { id: "delete", label: "Delete" },
  { id: "move", label: "Move" },
  { id: "info", label: "Info" },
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
  /** Whether the submenu of the highlighted entry is open. */
  isSubmenuOpen: boolean;
  /** The highlighted entry of the submenu, or null while the keys still go to the menu. */
  submenuIndex: number | null;
  openMenu: (targetPaths: readonly string[], anchor: MenuAnchor, options?: FileMenuOptions) => void;
  /** Opens a menu with other entries. `run` gets the id of the chosen one. */
  openMenuWith: <Item extends MenuEntry>(items: readonly Item[], anchor: MenuAnchor, run: (id: Item["id"]) => void) => void;
  run: ((id: string) => void) | null;
  closeMenu: () => void;
  moveHighlight: (delta: number) => void;
  /** Also opens the submenu of the entry, if it has one, and closes any other. */
  setHighlight: (index: number) => void;
  setSubmenuHighlight: (index: number) => void;
  /** Opens the submenu of the highlighted entry, if it has one, and highlights its first entry. */
  enterSubmenu: () => void;
  leaveSubmenu: () => void;
  /** Uses the highlighted entry, or the one with the id. An entry with a submenu opens it. */
  activate: (id?: string) => void;
}

const NO_SUBMENU = { isSubmenuOpen: false, submenuIndex: null };
const CLOSED = {
  open: false,
  items: FILE_MENU_ITEMS,
  targetPaths: [],
  anchor: null,
  highlightedIndex: 0,
  run: null,
  ...NO_SUBMENU,
};

export const useContextMenuStore = create<ContextMenuState>((set, get) => ({
  ...CLOSED,

  openMenu: (targetPaths, anchor, { hidden = [], run } = {}) => {
    const items = FILE_MENU_ITEMS.filter((item) => !hidden.includes(item.id));
    set({ ...CLOSED, open: true, items, targetPaths: [...targetPaths], anchor, run: run ?? null });
  },

  openMenuWith: (items, anchor, run) => set({ ...CLOSED, open: true, items, anchor, run }),

  closeMenu: () => set(CLOSED),

  moveHighlight: (delta) =>
    set(({ highlightedIndex, items, submenuIndex }) => {
      const children = items[highlightedIndex].children;
      if (children && submenuIndex !== null) return { submenuIndex: wrapHighlight(submenuIndex + delta, children.length) };
      return { ...NO_SUBMENU, highlightedIndex: wrapHighlight(highlightedIndex + delta, items.length) };
    }),

  setHighlight: (index) =>
    set(({ items }) => {
      const highlightedIndex = clampHighlight(index, items.length);
      return { highlightedIndex, isSubmenuOpen: items[highlightedIndex].children !== undefined, submenuIndex: null };
    }),

  setSubmenuHighlight: (submenuIndex) => set({ submenuIndex }),

  enterSubmenu: () =>
    set(({ items, highlightedIndex, submenuIndex }) =>
      items[highlightedIndex].children ? { isSubmenuOpen: true, submenuIndex: submenuIndex ?? 0 } : {},
    ),

  leaveSubmenu: () => set(NO_SUBMENU),

  activate: (id) => {
    const { items, highlightedIndex, submenuIndex, run, closeMenu, setHighlight, enterSubmenu } = get();
    const highlighted = items[highlightedIndex];
    const child = submenuIndex === null ? undefined : highlighted.children?.[submenuIndex];
    const chosen = id ?? child?.id ?? highlighted.id;
    const parentIndex = items.findIndex((item) => item.id === chosen && item.children);
    if (parentIndex >= 0) {
      setHighlight(parentIndex);
      // With the mouse, nothing in the submenu is highlighted before the pointer is there.
      if (id === undefined) enterSubmenu();
      return;
    }
    closeMenu();
    run?.(chosen);
  },
}));
