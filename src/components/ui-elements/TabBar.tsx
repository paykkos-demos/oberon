/**
 * The tab bar: the row of tabs that sits at the top of the editor, one tab per
 * open file. Each tab shows the file's name and an "×" that closes it; the active
 * tab is raised so it reads as the one the editor is showing.
 *
 * The bar is fully presentational: it is handed the tabs, the active path, and the
 * callbacks, and it renders exactly what it is given. All tab state — which files
 * are open, which is active, each one's buffer — lives in the editor store
 * (`src/store/editor.ts`), so the bar never owns or mutates it. It reports a
 * press on a tab via `onActivate` and a press on the "×" via `onClose`, and the
 * parent (the view) turns those into store actions.
 *
 * The "×" is its own target and halts the event, so closing a tab never also
 * activates it: a click on the "×" is a whole action, not a click on the tab
 * behind it. A press on the bar's empty space, past the last tab, is not a tab at
 * all — it falls through to the panel, which reports the selection and takes focus.
 */
import { useState } from "react";
import { palette } from "../../theme";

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
 * a long path does not push the rest of the bar off the screen.
 */
const TAB_NAME_MAX = 24;

/**
 * One tab: the file's name beside an "×" that closes it.
 *
 * The tab is a button in every sense, with three visual states:
 *  - active:   raised surface, bright name (the one the editor shows)
 *  - hovered:  raised surface, bright name (an inactive tab under the pointer)
 *  - idle:     flat surface, dim name
 *
 * The active tab wins over a hover, so the tab the editor is showing stays the
 * brightest thing on the bar even while the pointer rests on an inactive one.
 */
function Tab({
  tab,
  active,
  onActivate,
  onClose,
}: {
  tab: TabBarTab;
  active: boolean;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
}) {
  const [hovered, setHovered] = useState(false);

  // The active tab takes the raised surface; a hovered inactive tab takes the
  // slightly brighter hover surface; an idle tab is flat. The name is bright on the
  // active and hovered tabs and dim on the idle one, so the eye is drawn to the tab
  // the editor is showing and to whatever is under the pointer.
  const backgroundColor = active
    ? palette.surfaceFocus
    : hovered
      ? palette.surfaceHover
      : palette.panel;
  const fg = active || hovered ? palette.text : palette.textDim;

  // Show the name cut to the tab's fixed width. The cut keeps the bar's rows even:
  // every tab is the same width, so the row of tabs lines up.
  const name =
    tab.name.length > TAB_NAME_MAX
      ? `${tab.name.slice(0, TAB_NAME_MAX - 1)}…`
      : tab.name;

  return (
    <box
      flexDirection="row"
      backgroundColor={backgroundColor}
      flexShrink={0}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      onMouseUp={() => onActivate(tab.path)}
    >
      <text fg={fg} wrapMode="none" flexShrink={0}>
        {name}
      </text>
      {/*
        The close button is its own target and halts the event, so a click on the
        "×" closes the tab without also activating it. Stopping the event also keeps
        it from bubbling to the tab's own press handler, so the "×" reports the
        close itself before halting propagation.
      */}
      <text
        fg={fg}
        paddingLeft={1}
        flexShrink={0}
        onMouseUp={(e) => {
          onClose(tab.path);
          e.stopPropagation();
        }}
      >
        ×
      </text>
    </box>
  );
}

/**
 * The tab bar: a row of tabs, one per open file, with the active one raised.
 *
 * The bar is fully presentational. It is handed the tabs, the active path, and the
 * callbacks, and it renders exactly what it is given. When no file is open, the bar
 * is an empty strip rather than a row of nothing, so the editor's chrome stays
 * intact with no tabs to show.
 */
export function TabBar({ focused, tabs, activePath, onActivate, onClose }: TabBarProps) {
  return (
    <box
      flexDirection="row"
      backgroundColor={focused ? palette.surfaceFocus : palette.panel}
      flexShrink={0}
      height={1}
    >
      {tabs.map((tab) => (
        <Tab
          key={tab.path}
          tab={tab}
          active={tab.path === activePath}
          onActivate={onActivate}
          onClose={onClose}
        />
      ))}
    </box>
  );
}