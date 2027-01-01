export const palette = {
  background: "#1a1b26",
  panel: "#16161e",
  surfaceFocus: "#1f2335",
  surfaceHover: "#2a2f45",
  /** Text fields, which have no frame. */
  field: "#0c0d14",
  /** Active buttons, and the text that was searched for. */
  marked: "#3d59a1",

  borderDim: "#3b4261",
  muted: "#565f89",
  textDim: "#a9b1d6",
  text: "#c0caf5",

  accent: "#7aa2f7",
  highlight: "#ff9e64",

  gitModified: "#e0af68",
  gitAdded: "#9ece6a",
  gitDeleted: "#f7768e",

  iconOutline: "#ffffff",

  /** The squares behind transparent pictures. Black and white both stand out from them. */
  checkerLight: "#8b8fa3",
  checkerDark: "#747890",
} as const;

/** How bright the app stays behind an open menu or tooltip. */
export const BACKDROP_BRIGHTNESS = 0.75;

export const iconBackground = palette.panel;
