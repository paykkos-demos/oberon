import { create } from "zustand";

export type MenuItemId = "open-folder" | "exit";

export interface MenuItem {
  id: MenuItemId;
  label: string;
}

export const MENU_ITEMS: readonly MenuItem[] = [
  { id: "open-folder", label: "Open Folder" },
  { id: "exit", label: "Exit" },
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

  moveHighlight: (delta) => {
    const count = MENU_ITEMS.length;
    if (count === 0) return;
    const { highlightedIndex } = get();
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

export function isMenuBarOpen(): boolean {
  return useMenuBarStore.getState().open;
}
