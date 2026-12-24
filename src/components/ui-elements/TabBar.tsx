/**
 * The tab bar: the strip of tabs that sits at the top of the editor, one tab per
 * open file, styled after OpenCode's session tabs. Each chip carries the file's
 * Seti icon — the same icon the file tree shows, resolved and rasterized by
 * `src/utils/icons` — composited onto the chip's own surface.
 *
 * ## Layout
 *
 * The strip wraps into as many rows as the open files need, so a project with a
 * dozen open files shows a block of tabs rather than a single clipped line.
 *
 * The wrapping is decided here, by hand, rather than by the layout engine — and
 * the reason is the strip's first row. The panel above already draws a line: its
 * own top border, carrying the "code editor" title. A second line directly
 * beneath it, drawn by the topmost row of tabs, is redundant. Only the rows below
 * the first carry a top border, as the separator between them and the row above,
 * so the topmost row hangs off the panel's title instead of drawing its own edge.
 *
 * OpenTUI has no way to ask a box which wrapped row it landed in, so the rows are
 * computed here, from the columns the strip actually has.
 *
 * Each chip is deliberately compact: it is sized to its icon and file name, and
 * the strip carries no blank row between rows of chips, so the strip packs as
 * many tab rows as fit into as little vertical space as possible. The bar grows
 * downward as rows are added and never clips a name; the strip's own height is
 * whatever the tabs occupy.
 *
 * ## Visual states (OpenCode's session-tab language)
 *
 * Each tab reads its state from two things: whether it is the tab the editor shows
 * (active), and whether the pointer is over it (hovered). The three combinations
 * map to three border tones, three surfaces, and two text weights, so the eye is
 * always drawn to the tab the editor is showing and to whatever is under the
 * pointer:
 *
 *  - active:   accent border, raised surface (surfaceFocus), bold bright name
 *  - hovered:  muted border, hover surface (surfaceHover), bright name
 *  - idle:     dim border, flat surface (panel), dim name
 *
 * The active tab wins over a hover, so the tab the editor is showing stays the most
 * outlined thing on the strip even while the pointer rests on an inactive one.
 *
 * ## The close affordance
 *
 * The "×" is revealed only while the pointer is over the tab, the same way
 * OpenCode's close mark appears on hover, which keeps the strip clean when nothing
 * is being pointed at. The "×" lives in a slot that is always reserved — a space
 * when the tab is idle, the "×" when it is hovered — so revealing it never changes
 * the tab's width and never reflows the row. The slot is its own target and halts
 * the event, so a click on the "×" closes the tab without also activating it; a
 * click on the tab's empty space, by contrast, falls through to the tab's own
 * press handler and activates it.
 */
import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/react";
import { iconSourceForFile } from "../../utils/icons";
import { useRepaintToken } from "../../utils/repaint";
import { palette } from "../../theme";
import { TREE_PANEL_WIDTH, PANEL_GAP } from "../../layout";

/**
 * The tabs to list, in the order they were opened. Each carries the path it is
 * keyed by and the name shown on it; the bar needs neither the buffer nor the
 * filetype, so it takes only the two fields it paints with.
 */
export interface TabBarTab {
  /** Absolute path to the file; the key the tab is identified by. */
  path: string;
  /** The file's name, shown on the tab. */
  name: string;
}

export interface TabBarProps {
  /**
   * Whether the panel the bar sits in currently holds focus. The bar's surface
   * tracks it, the same way the editor's own surface does, so the bar and the
   * buffer it sits above read as one panel.
   */
  focused: boolean;
  /** The open files, in the order they were opened. */
  tabs: TabBarTab[];
  /** The path of the tab the editor shows, or null when no file is open. */
  activePath: string | null;
  /** Make the pressed tab active. The parent decides what that means. */
  onActivate: (path: string) => void;
  /** Close the pressed tab. The parent decides what that means. */
  onClose: (path: string) => void;
}

/**
 * How many characters of a file's name a tab shows before it is cut. A tab is a
 * fixed, predictable width rather than one that scales with the longest name, so
 * a long path does not push the rest of the strip off the screen.
 */
const TAB_NAME_MAX = 24;

/**
 * The icon cell area, mirroring the file tree: terminal cells are roughly twice as
 * tall as they are wide, so a 2x1 cell region is square in pixels — the right
 * shape for the square Seti glyphs.
 */
const ICON_WIDTH = 2;
const ICON_HEIGHT = 1;

/**
 * The columns a chip takes beside the name it shows: the rounded border on each
 * side, the padding on each side, the icon slot, the gaps between the icon, name,
 * and close slot, and the close slot itself, which is always reserved whether or
 * not its "×" is showing.
 */
const CHIP_CHROME = 9;

/**
 * The width, in columns, of the strip's available room: the terminal's width minus
 * everything that sits to its left — the file-tree sidebar, the gap between the
 * two panels, and the editor panel's own left border.
 */
function useStripWidth(): number {
  const { width } = useTerminalDimensions();
  return Math.max(0, width - TREE_PANEL_WIDTH - PANEL_GAP - 1);
}

/**
 * The width a tab occupies, in columns: the name it shows, cut to the tab's fixed
 * maximum, plus the chip's own chrome.
 */
function tabWidth(name: string): number {
  return Math.min(name.length, TAB_NAME_MAX) + CHIP_CHROME;
}

/**
 * Splits the open files into rows, greedily, so each row is as full as the strip's
 * room allows. A row is never left empty while a tab is still to place, and a tab
 * is never split across rows.
 */
function intoRows(tabs: TabBarTab[], available: number) {
  const rows: TabBarTab[][] = [];
  let row: TabBarTab[] = [];
  let used = 0;

  for (const tab of tabs) {
    const width = tabWidth(tab.name);
    if (row.length > 0 && used + width > available) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(tab);
    used += width;
  }
  if (row.length > 0) rows.push(row);

  return rows;
}

/**
 * One tab: the file's Seti icon and name beside a close "×" that is revealed on
 * hover.
 *
 * The tab is a button in every sense, with three visual states decided by whether
 * it is active and whether the pointer is over it:
 *  - active:   raised surface, bold bright name (the one the editor shows)
 *  - hovered:  hover surface, bright name (an inactive tab under the pointer)
 *  - idle:     flat surface, dim name
 *
 * The active tab wins over a hover for the surface, so the tab the editor is
 * showing stays the most raised thing on the strip even while the pointer rests on
 * an inactive one.
 *
 * A tab in the topmost row draws no top border: the panel's own border, carrying
 * its title, is already the line above it, so a second one directly beneath would
 * be redundant. Every row below the first draws one, as the edge between it and
 * the row above.
 */
function Tab({
  tab,
  active,
  topmost,
  onActivate,
  onClose,
}: {
  tab: TabBarTab;
  active: boolean;
  topmost: boolean;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}) {
  const [hovered, setHovered] = useState(false);

  // Subscribe to the repaint token so this tab re-renders after a settled resize,
  // the same way the tree's rows do. The token is folded into the icon cache key,
  // so a bump misses the memo and produces a fresh PNG reference — which is what
  // makes the <image> below reconfigure and repaint. Nothing unmounts, so the
  // tab's own state survives.
  useRepaintToken();

  // Each tab is a bordered chip, and the border, surface, and name all read the
  // same state so the three states stay visually distinct. The active tab is the
  // most raised and most outlined: an accent outline on the raised surface, with a
  // bold bright name. A hovered inactive tab is a step down: a muted outline on the
  // hover surface, with a bright name. An idle tab is flat: a dim outline on the
  // flat surface, with a dim name. The accent wins over a hover, so the tab the
  // editor is showing stays the most outlined thing on the strip even while the
  // pointer rests on an inactive one.
  const backgroundColor = active
    ? palette.surfaceFocus
    : hovered
      ? palette.surfaceHover
      : palette.panel;
  const borderColor = active ? palette.accent : hovered ? palette.muted : palette.borderDim;
  const fg = active || hovered ? palette.text : palette.textDim;

  // The icon is composited onto the chip's own surface, the same way the tree's
  // rows do, so the glyph blends into it whether the tab is active, hovered, or
  // idle. The chip has three surfaces, and the icon tracks whichever is current,
  // so an active or hovered tab's icon never sits on a square of a different tone.
  const source = iconSourceForFile(tab.path, 32, backgroundColor);

  // Show the name cut to the tab's fixed width. The cut keeps the strip's rows
  // even: every tab is at most this wide, so a long path never pushes the rest of
  // the row off the screen.
  const name =
    tab.name.length > TAB_NAME_MAX
      ? `${tab.name.slice(0, TAB_NAME_MAX - 1)}…`
      : tab.name;

  return (
    <box
      flexDirection="row"
      gap={1}
      border={topmost ? ["left", "right"] : ["top", "left", "right"]}
      borderStyle="rounded"
      borderColor={borderColor}
      backgroundColor={backgroundColor}
      paddingX={1}
      flexShrink={0}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={() => onActivate(tab.path)}
    >
      <image
        source={source}
        protocol="auto"
        fit="fit"
        width={ICON_WIDTH}
        height={ICON_HEIGHT}
        flexShrink={0}
      />
      <text
        fg={fg}
        wrapMode="none"
        flexShrink={0}
        attributes={active ? TextAttributes.BOLD : undefined}
      >
        {name}
      </text>
      {/*
        The close slot. It is always the same width — a space when the tab is idle,
        the "×" when it is hovered — so revealing the "×" never changes the tab's
        width and never reflows the row. The "×" is not bold, the same way OpenCode
        keeps its close mark a plain control rather than a second run of text. The
        slot is its own target and halts the event only while the tab is hovered, so
        a click on the "×" closes the tab without also activating it; a click on the
        tab's empty space, by contrast, falls through to the tab's own press handler
        and activates it.
      */}
      <text
        fg={fg}
        flexShrink={0}
        onMouseUp={(e) => {
          if (!hovered) return;
          onClose(tab.path);
          e.stopPropagation();
        }}
      >
        {hovered ? "×" : " "}
      </text>
    </box>
  );
}

/**
 * The tab bar: a strip of tabs, one per open file, with the active one raised and
 * bold, wrapping into as many rows as the open files need.
 *
 * The bar is fully presentational. It is handed the tabs, the active path, and the
 * callbacks, and it renders exactly what it is given. The rows are packed by hand,
 * from the columns the strip actually has, rather than by the layout engine, so
 * the topmost row can be drawn without a top border of its own: the panel above
 * already carries that line, in its title. When no file is open, the bar is an
 * empty strip rather than a row of nothing, so the editor's chrome stays intact
 * with no tabs to show.
 */
export function TabBar({ focused, tabs, activePath, onActivate, onClose }: TabBarProps) {
  const available = useStripWidth();
  const rows = intoRows(tabs, available);

  return (
    <box
      flexDirection="column"
      backgroundColor={focused ? palette.surfaceFocus : palette.panel}
      flexShrink={0}
      minHeight={1}
    >
      {rows.map((row, index) => (
        <box key={row[0].path} flexDirection="row" alignItems="flex-start">
          {row.map((tab) => (
            <Tab
              key={tab.path}
              tab={tab}
              active={tab.path === activePath}
              topmost={index === 0}
              onActivate={onActivate}
              onClose={onClose}
            />
          ))}
        </box>
      ))}
    </box>
  );
}