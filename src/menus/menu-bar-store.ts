import { create } from "zustand";
import { primaryKeyName, primaryName } from "../shared/primary-modifier";
import type { TextCommand } from "../shared/clipboard-keys";
import { saveAllKeyName } from "../shared/save-keys";
import { redoKeyName } from "../shared/undo-keys";
import { clampHighlight, wrapHighlight } from "./highlight";
import type { MenuEntry } from "./menu-width";
import { TEXT_MENU_ITEMS } from "./text-menu-items";

export type MenuItemId = "open-folder" | "save" | "save-all" | "exit" | "undo" | "redo" | TextCommand;

export interface MenuItem extends MenuEntry {
  id: MenuItemId;
}

/** `menuItemForKey` handles the keys named here. */
export const MENUS = {
  File: [
    { id: "open-folder", label: "Open Folder", keys: `${primaryKeyName()}+O` },
    { id: "save", label: "Save", keys: `${primaryKeyName()}+S` },
    { id: "save-all", label: "Save All", keys: saveAllKeyName() },
    { id: "exit", label: "Exit", keys: `${primaryName()}+W` },
  ],
  Edit: [
    { id: "undo", label: "Undo", keys: `${primaryKeyName()}+Z` },
    { id: "redo", label: "Redo", keys: redoKeyName() },
    ...TEXT_MENU_ITEMS,
  ],
} as const satisfies Record<string, readonly MenuItem[]>;

export type MenuName = keyof typeof MENUS;

export const MENU_NAMES = Object.keys(MENUS) as MenuName[];

export interface MenuBarState {
  open: boolean;
  /** The menu that is open, or was the last one. */
  activeMenu: MenuName;
  highlightedIndex: number;
  openMenu: (menu?: MenuName) => void;
  closeMenu: () => void;
  /** Goes to the menu beside the open one. */
  openNextMenu: (delta: number) => void;
  moveHighlight: (delta: number) => void;
  setHighlight: (index: number) => void;
}

export const useMenuBarStore = create<MenuBarState>((set, get) => ({
  open: false,
  activeMenu: "File",
  highlightedIndex: 0,

  openMenu: (activeMenu = "File") => set({ open: true, activeMenu, highlightedIndex: 0 }),

  closeMenu: () => set({ open: false, highlightedIndex: 0 }),

  openNextMenu: (delta) => {
    const next = MENU_NAMES.indexOf(get().activeMenu) + delta;
    get().openMenu(MENU_NAMES[wrapHighlight(next, MENU_NAMES.length)]);
  },

  moveHighlight: (delta) =>
    set((state) => ({ highlightedIndex: wrapHighlight(state.highlightedIndex + delta, MENUS[state.activeMenu].length) })),

  setHighlight: (index) =>
    set((state) => ({ highlightedIndex: clampHighlight(index, MENUS[state.activeMenu].length) })),
}));
