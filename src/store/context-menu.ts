import { create } from "zustand";

export interface ContextMenuItem {
  id: "open" | "rename" | "delete" | "move";
  label: string;
}

export const CONTEXT_MENU_ITEMS: readonly ContextMenuItem[] = [
  { id: "open", label: "Open" },
  { id: "rename", label: "Rename" },
  { id: "delete", label: "Delete" },
  { id: "move", label: "Move" },
];

export interface MenuAnchor {
  x: number;
  y: number;
}

export interface ContextMenuState {
  open: boolean;
  targetPaths: readonly string[];
  anchor: MenuAnchor | null;
  highlightedIndex: number;
  openMenu: (targetPaths: readonly string[], anchor: MenuAnchor) => void;
  closeMenu: () => void;
  moveHighlight: (delta: number) => void;
  setHighlight: (index: number) => void;
  activate: () => void;
}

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
    get().closeMenu();
  },
}));

export function isContextMenuOpen(): boolean {
  return useContextMenuStore.getState().open;
}
