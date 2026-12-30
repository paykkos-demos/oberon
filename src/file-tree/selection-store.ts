import { create } from "zustand";

export interface TreeReveal {
  path: string;
}

export interface SelectionState {
  selectedPaths: ReadonlySet<string>;
  cursorPath: string | null;
  anchorPath: string | null;
  /** The row to scroll to. Each request is a new object, so the same row can be asked for again. */
  revealed: TreeReveal | null;
  select: (path: string) => void;
  reveal: (path: string) => void;
  extend: (path: string, visibleOrder: readonly string[]) => void;
  toggle: (path: string) => void;
  clear: () => void;
  moveCursor: (delta: number, visibleOrder: readonly string[]) => void;
  setCursor: (path: string) => void;
  selectAll: (visibleOrder: readonly string[]) => void;
}

export const useSelectionStore = create<SelectionState>((set, get) => ({
  selectedPaths: new Set<string>(),
  cursorPath: null,
  anchorPath: null,
  revealed: null,

  select: (path) =>
    set({ selectedPaths: new Set([path]), anchorPath: path, cursorPath: path }),

  reveal: (path) => {
    get().select(path);
    set({ revealed: { path } });
  },

  extend: (path, visibleOrder) => {
    const { anchorPath } = get();
    const from = anchorPath === null ? -1 : visibleOrder.indexOf(anchorPath);
    const to = visibleOrder.indexOf(path);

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

    let next: number;
    if (current === -1) next = delta > 0 ? 0 : visibleOrder.length - 1;
    else next = Math.max(0, Math.min(visibleOrder.length - 1, current + delta));

    set({ cursorPath: visibleOrder[next] });
  },

  setCursor: (path) => set({ cursorPath: path }),

  selectAll: (visibleOrder) =>
    set({ selectedPaths: new Set(visibleOrder) }),
}));
