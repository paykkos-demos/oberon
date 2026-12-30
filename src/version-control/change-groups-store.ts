import { create } from "zustand";

export type ChangeGroupId = "staged" | "unstaged";

export interface ChangeGroupsStore {
  collapsed: ReadonlySet<ChangeGroupId>;
  toggle: (group: ChangeGroupId) => void;
}

export const useChangeGroupsStore = create<ChangeGroupsStore>((set) => ({
  collapsed: new Set(),
  toggle: (group) =>
    set((state) => {
      const collapsed = new Set(state.collapsed);
      if (!collapsed.delete(group)) collapsed.add(group);
      return { collapsed };
    }),
}));
