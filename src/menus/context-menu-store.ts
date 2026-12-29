import { create } from "zustand";
import { clampHighlight, wrapHighlight } from "./highlight";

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

  moveHighlight: (delta) =>
    set((state) => ({ highlightedIndex: wrapHighlight(state.highlightedIndex + delta, CONTEXT_MENU_ITEMS.length) })),

  setHighlight: (index) => set({ highlightedIndex: clampHighlight(index, CONTEXT_MENU_ITEMS.length) }),

  activate: () => {
    get().closeMenu();
  },
}));
