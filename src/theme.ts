/**
 * The app's color palette (Tokyo Night), as a single source of truth.
 *
 * The same hex values the views paint with are gathered here so every consumer
 * — the views themselves and the icon pipeline — reads from one place instead of
 * repeating magic strings. The icon pipeline in particular needs the panel's
 * background color so a rasterized glyph's backing matches the panel it sits on.
 */
export const palette = {
  // ── Surfaces, darkest first ─────────────────────────────────────────────
  /** Terminal / app background, behind everything. */
  background: "#1a1b26",
  /** Panel background — the surface panels and their icons sit on. */
  panel: "#16161e",
  /** Raised surface for a focused button. */
  surfaceFocus: "#1f2335",
  /** Raised surface for a hovered button. */
  surfaceHover: "#2a2f45",

  // ── Foregrounds, dimmest first ──────────────────────────────────────────
  /** Dim / inactive border (an unfocused button). */
  borderDim: "#3b4261",
  /** Muted / secondary: directory names, hints, secondary borders. */
  muted: "#565f89",
  /** Dim text: an inactive button's label. */
  textDim: "#a9b1d6",
  /** Primary text: file names, a focused button's label. */
  text: "#c0caf5",

  // ── Accents ──────────────────────────────────────────────────────────────
  /** Primary accent: the editor panel, the ASCII headline. */
  accent: "#7aa2f7",
  /** Secondary accent: hover / highlight, a focused button's border. */
  highlight: "#ff9e64",
} as const;

/**
 * The background color an icon is rasterized onto. Seti glyphs are authored for a
 * transparent background, so we composite them onto the panel background — the
 * surface the icons actually sit on — which makes them blend into the panel.
 */
export const iconBackground = palette.panel;