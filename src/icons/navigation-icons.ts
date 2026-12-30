import type { NavigationTabId } from "../navigation/navigation-tabs";

interface NavigationIcon {
  name: string;
  /** Evens out the sizes: the glyphs fill different parts of their canvas. */
  scale: number;
}

export const navigationIcons: Record<NavigationTabId, NavigationIcon> = {
  files: { name: "folder", scale: 0.64 },
  search: { name: "search", scale: 0.975 },
  "version-control": { name: "git", scale: 1.09 },
  agent: { name: "agent", scale: 0.71 },
};
