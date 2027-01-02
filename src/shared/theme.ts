/**
 * The colors keep the contrast of WCAG 2 level AA: 4.5 for text and 3 for borders and other marks, on every surface they
 * are used on. `test/theme.test.tsx` checks that.
 */
export const palette = {
  background: "#1a1b26",
  panel: "#16161e",
  surfaceFocus: "#1f2335",
  surfaceHover: "#2a2f45",
  /** Behind selected files. Not the color of hover, so that both can be told apart. */
  surfaceSelected: "#142d5e",
  /** Text fields, which have no frame. */
  field: "#0c0d14",
  /** Active buttons, and the text that was searched for. Only `markedText` is readable on it. */
  marked: "#4c6cbd",
  markedText: "#ffffff",
  /** Behind the thumb of a scrollbar, which has to stand out from it. */
  track: "#444c70",

  borderDim: "#6f79a6",
  /** The quietest text, such as comments and hints. */
  muted: "#8d96c0",
  textDim: "#a9b1d6",
  text: "#c0caf5",

  accent: "#7aa2f7",
  highlight: "#ff9e64",

  gitModified: "#e0af68",
  gitAdded: "#9ece6a",
  gitDeleted: "#f7768e",

  /** Behind the lines of a file that were added or removed. */
  diffAdded: "#123726",
  diffRemoved: "#501d2d",

  iconOutline: "#ffffff",

  /** The squares behind transparent pictures. Black and white both stand out from them. */
  checkerLight: "#8b8fa3",
  checkerDark: "#747890",
} as const;

/** How bright the app stays behind an open menu or tooltip. */
export const BACKDROP_BRIGHTNESS = 0.75;

export const iconBackground = palette.panel;
