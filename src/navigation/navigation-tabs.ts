export type NavigationTabId = "files" | "search" | "version-control" | "agent";

export interface NavigationTabInfo {
  id: NavigationTabId;
  label: string;
}

export const NAVIGATION_TABS: readonly NavigationTabInfo[] = [
  { id: "files", label: "File tree" },
  { id: "search", label: "File search" },
  { id: "version-control", label: "Version control" },
  { id: "agent", label: "Agent mode" },
];
