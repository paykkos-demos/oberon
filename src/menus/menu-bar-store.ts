import { create } from "zustand";
import { primaryKeyName, primaryName } from "../shared/primary-modifier";
import { clampHighlight, wrapHighlight } from "./highlight";
import type { MenuEntry } from "./menu-width";

export type MenuItemId = "open-folder" | "exit";

export interface MenuItem extends MenuEntry {
  id: MenuItemId;
}

/** `menuItemForKey` handles the keys named here. */
export const MENU_ITEMS: readonly MenuItem[] = [
  { id: "open-folder", label: "Open Folder", keys: `${primaryKeyName()}+O` },
  { id: "exit", label: "Exit", keys: `${primaryName()}+W` },
];

export interface MenuBarState {
  open: boolean;
  highlightedIndex: number;
  openMenu: () => void;
  closeMenu: () => void;
  toggleMenu: () => void;
  moveHighlight: (delta: number) => void;
  setHighlight: (index: number) => void;
}

export const useMenuBarStore = create<MenuBarState>((set, get) => ({
  open: false,
  highlightedIndex: 0,

  openMenu: () => set({ open: true, highlightedIndex: 0 }),

  closeMenu: () => set({ open: false, highlightedIndex: 0 }),

  toggleMenu: () => (get().open ? get().closeMenu() : get().openMenu()),

  moveHighlight: (delta) =>
    set((state) => ({ highlightedIndex: wrapHighlight(state.highlightedIndex + delta, MENU_ITEMS.length) })),

  setHighlight: (index) => set({ highlightedIndex: clampHighlight(index, MENU_ITEMS.length) }),
}));
