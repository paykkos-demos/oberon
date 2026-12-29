# File tree panel — rows, icons, selection & focus

`src/components/ui-elements/FileTreePanel.tsx` is a bordered, titled pane that
lists the project's files and directories as **icon + name rows**. It is fully
presentational: it is handed the entries, the set of open directories, the
selected paths, the cursor, and the callbacks, and it renders exactly what it is
given. All tree state — which directories are open, what a directory contains,
which rows are selected — lives in the stores, so the panel never owns or mutates
it.

This doc explains the panel's custom chrome: its rows, its selection and cursor
channels, its focus state, and its scrollbar.

## Rows

Each row is a `<box>` of three parts, laid out left to right:

- An **open/close indicator** — a fixed one-cell gutter (`INDICATOR_WIDTH`).
  Folders carry `▸` closed / `▾` open; file rows show a blank gutter in its place,
  so every folder's icon stays aligned.
- The entry's **icon**, a Seti glyph painted with OpenTUI's image pipeline.
- The entry's **name**, indented by the entry's nesting level (`depth * 2`
  columns of padding).

The icon cell area is a 2×1 cell region (`ICON_WIDTH` × `ICON_HEIGHT`). Terminal
cells are roughly twice as tall as they are wide, so a 2×1 region is square in
pixels — the right shape for the square Seti glyphs, at the standard ~16px icon
size.

The icon is **composited onto the row's own surface** (the selection's channel)
so the glyph blends in whether the row is selected or not — otherwise a selected
row's icons would sit on a square of the unselected (darker) panel color. See
`docs/icons.md` for the full icon pipeline.

## Mouse interaction

Each row reports its own gestures, and the panel reports the panel-level gestures,
so the parent decides what each means:

- A **single click** on a row selects it.
- A **shift+click** extends the selection from the anchor.
- A **ctrl+click** toggles the row's membership in the selection.
- A **double-click** on a folder toggles it; a double-click on a file opens it in
  the editor. OpenTUI has no native double-click, so the panel measures the gap
  between clicks itself (`DOUBLE_CLICK_MS`).
- A **right-click** is a gesture for the context menu, not for the row's own
  actions: it reports the gesture with the pointer's position, and the parent
  decides what it means.

The indicator is its own single-click target: one click on it toggles the folder,
without needing the second click of a pair, and it stops propagation so the event
never reaches the row's double-click timer.

## Selection & cursor — two independent channels

Each row carries two independent states of its own, decided by the parent via the
`selectedPaths` and `cursorPath` props, the same two channels the desktop
explorers use:

- **The selection (bg)** — a selected row is painted on the raised hover surface
  (`palette.surfaceHover`), brighter than either panel surface, so the selection
  reads as a raised band across the whole row, focused or not. An unselected row
  is flat, the panel's own surface, focused or not.
- **The cursor (fg)** — the row the keyboard is on paints its name and indicator
  in the accent tone (`palette.accent`), a foreground channel of its own, so the
  cursor reads differently from a selection even when both land on the same row.
  An ignored entry (matched by the repo's ignore rules) loses its muted tone to
  the cursor — the cursor is the stronger signal, the row the keyboard is on.

The two channels are **orthogonal**: a row can be selected without being the
cursor, the cursor without being selected, or both at once, and each is decided by
the parent independently.

## Focus

The panel has two visual states, decided by the parent via the `focused` prop:

- **focused** — highlight border, raised surface, bright title
- **unfocused** — dim border, flat panel background, dim title

`focused` is a plain `boolean` prop, and the panel only **renders** that state —
it never owns or mutates it. The single piece of focus state lives in the
**focus store** (`src/store/focus.ts`), a Zustand store that is the source of
truth for which panel holds focus. The view (`CodeTreeView`) reads the store and
hands the panel `focused={focused === "tree"}`, so there is no second copy of the
value to fall out of sync.

Focus is **controlled globally**: exactly one of the two panels is focused at a
time, and giving a panel focus is a single store action. Each panel reports a
mouse interaction (a press, a release, or a wheel) via its `onSelect` callback,
and the view turns that into a focus change — `setFocus("tree")` or
`setFocus("editor")` — so the previously focused panel loses focus. The panel
never decides what a click means on its own; it only reports the gesture.

The `focused` flag drives the whole visual state, one tone per channel:

| Channel | Focused | Unfocused |
|---|---|---|
| Border | `palette.highlight` | `palette.borderDim` |
| Title | `palette.text` | `palette.textDim` |
| Background | `palette.surfaceFocus` | `palette.panel` |
| Scrollbar track | `palette.muted` (always) | `palette.muted` (always) |
| Scrollbar thumb | `palette.accent` | `palette.textDim` |
| Scrollbar arrows | `palette.accent` | `palette.textDim` |

The same `focused` flag also decides the scrollbar's thumb and arrows, so the
whole panel dims or brightens as one when focus moves between the tree and the
editor. See `docs/code-editor-panel.md` for the other half of this pattern — the
code editor panel renders the same two states from the same global store.

## Scrollbars

The panel uses the native `<scrollbox>`, scrolling on both axes, and colors its bars
through `verticalScrollbarOptions` and `horizontalScrollbarOptions`. A bar hides
itself when its axis fits.

- The **track** is always the muted tone (`palette.muted`) — the "empty rail" the
  thumb slides along.
- The **thumb** and the **arrows** (▲▼◀▶) take the accent (`palette.accent`) when
  focused and `palette.textDim` when unfocused, so they never disappear into the
  rail.
- The part **under the pointer** (one arrow, or a thumb) takes `palette.highlight`,
  focused or not. The bare track has no hover. A dragged thumb stays highlighted
  until the button is released, even when the pointer leaves the bar.

The bars are not elements of their own, so the panel works out the hovered part from
the pointer's position and the bar's geometry (`partAt`). `paintBars` then draws what
the scrollbox has no option for:

- The horizontal track at **half height** (`paintSlimTrack`), as thin as the vertical
  one. Its first and last cell are half empty, which sets the track off from the
  arrows without moving it away from where the scrollbox takes clicks.
- The **hovered arrow**, because `arrowOptions` colors both arrows alike.

The scrollbox draws its bars after its own paint hooks, so `paintBars` hangs on a
one-cell box that comes after the scrollbox, on the panel's border corner.

The colors and the thumb geometry come from `src/components/ui-elements/scroll-bar.ts`,
which both panels share, so the two panels match.

## Long names

A name is never cut short: a row wider than the panel is reached by scrolling
sideways (the horizontal bar, a sideways wheel, or shift + wheel). The native text is
never measured wider than the visible area, so each name sets its own `minWidth`
(`Bun.stringWidth`). Without it the content would end before the name does. The rows
all stretch to the widest one, so a selection band always spans the panel.

## Scrolling the cursor into view

The one piece of state the panel owns is the scroll position. When the cursor moves
to a row that is out of view — a keypress, a jump, or a mouse click — the panel
scrolls the cursor's row into view, so the row the keyboard is on is never hidden
above or below the fold. It does this with the native
`scrollChildIntoView(cursorPath, { align: "nearest" })`, which moves the row the
least: a row already in view is left alone, so moving the cursor within the
visible rows never jitters the scroll.

Only the row counts: the panel puts the sideways position back after the call, so
moving the cursor never shifts the names.
