import { palette } from "./theme";

export interface TabColors {
  background: string;
  border: string;
  foreground: string;
}

/** The colors of a tab, in the code editor and in the navigation panel. */
export function tabColors(active: boolean, hovered: boolean): TabColors {
  if (active) return { background: palette.surfaceFocus, border: palette.accent, foreground: palette.text };
  if (hovered) return { background: palette.surfaceHover, border: palette.muted, foreground: palette.text };
  return { background: palette.panel, border: palette.borderDim, foreground: palette.textDim };
}
