/**
 * The "code tree" view: two panels arranged horizontally — a file tree on the
 * left and a code editor on the right.
 *
 * The tree is a live browser over the project's root folder: it lists the real
 * files and directories, opens and closes folders, and updates as the filesystem
 * changes. Double-clicking a file opens it in the editor as a tab; the editor is
 * a real, editable buffer, and edits live in memory only — nothing is ever
 * written to disk. The layout is a flex row, so the two panes split the
 * terminal width; the tree is given a fixed, narrower width than the editor.
 *
 * Focus, the editor buffer, and the tree's selection and cursor all live in
 * Zustand stores, the single source of truth: the view reads the focused panel
 * from the focus store, the buffer from the editor store, and the selected rows
 * and the cursor from the selection store, and passes them down to each panel as
 * props. Each panel reports a click via its `onSelect` callback, and the view
 * turns that into a focus change; the tree additionally reports a click on a row
 * — plain, extended, or toggled — and the view turns that into a selection, and
 * the view routes the keyboard to the selection store when the tree holds focus.
 */
import { useEffect, useRef } from "react";
import { useKeyboard, useOnResize } from "@opentui/react";
import { CodeEditorPanel } from "../ui-elements/CodeEditorPanel";
import { ContextMenu } from "../ui-elements/ContextMenu";
import { FileTreePanel } from "../ui-elements/FileTreePanel";
import { useDirectoryTree } from "../../utils/fs-tree";
import { useFocusStore } from "../../store/focus";
import { useEditorStore } from "../../store/editor";
import { useSelectionStore } from "../../store/selection";
import { useContextMenuStore, isContextMenuOpen } from "../../store/context-menu";
import { isMenuBarOpen } from "../../store/menu-bar";
import { palette } from "../../theme";
import { TREE_PANEL_WIDTH, PANEL_GAP } from "../../layout";
import { bumpRepaint } from "../../utils/repaint";

/**
 * The window (in milliseconds) of quiet after a terminal resize during which the
 * view waits before forcing the icons to repaint. OpenTUI already debounces the
 * raw resize events internally, and this adds a short settle window on top so the
 * rasterizer runs once per settled resize rather than once per intermediate size
 * of a drag.
 */
const RESIZE_SETTLE_MS = 100;

/**
 * Composes the two panel elements side by side: the live file tree on the left
 * with a fixed width, the code editor on the right taking the remaining space.
 *
 * The view reads the focused panel, the editor buffer, and the tree's selection
 * from the stores and passes them down to each panel as props. Clicking a panel
 * gives it focus; the previously focused panel loses it.
 */
export function CodeTreeView() {
  const focused = useFocusStore((s) => s.focused);
  const setFocus = useFocusStore((s) => s.setFocus);

  // The editor's open files, in the order they were opened, and the path of the one
  // the editor shows. The tabs, the active tab, and each tab's buffer all live in
  // the editor store, the single source of truth: the view reads them from the
  // store and passes them down to the panel as props, and the panel reports an
  // activate, a close, or a typed edit via the callbacks below, which the view
  // turns into store actions.
  const tabs = useEditorStore((s) => s.tabs);
  const activePath = useEditorStore((s) => s.activePath);
  const open = useEditorStore((s) => s.open);
  const activate = useEditorStore((s) => s.activate);
  const close = useEditorStore((s) => s.close);
  const setContent = useEditorStore((s) => s.setContent);
  const scrollOffsets = useEditorStore((s) => s.scrollOffsets);
  const setScrollOffset = useEditorStore((s) => s.setScrollOffset);

  const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The tree's live contents, sourced from the directory-tree store. The store
  // owns which directories are open and what each contains, and it re-reads a
  // directory whenever the filesystem reports a change, so the rows below are
  // always current without the view polling the disk.
  const { entries, openPaths, toggle: toggleDirectory } = useDirectoryTree();

  // The selection, sourced from the selection store: which rows are selected,
  // which row the cursor is on, and the anchor a range extends from. The store
  // owns the selected paths and the cursor, the same way it owns which
  // directories are open, and the view hands them down to the panel as props;
  // the panel reports a click on a row — plain, extended, or toggled — and the
  // view turns that into a store action.
  const selectedPaths = useSelectionStore((s) => s.selectedPaths);
  const cursorPath = useSelectionStore((s) => s.cursorPath);
  const select = useSelectionStore((s) => s.select);
  const extend = useSelectionStore((s) => s.extend);
  const toggle = useSelectionStore((s) => s.toggle);
  const clear = useSelectionStore((s) => s.clear);
  const moveCursor = useSelectionStore((s) => s.moveCursor);
  const setCursor = useSelectionStore((s) => s.setCursor);
  const selectAll = useSelectionStore((s) => s.selectAll);

  // The context menu, sourced from the context-menu store: whether it is open,
  // the rows it acts on, where it is anchored, and which option is highlighted.
  // The store owns the menu's state, the same way it owns the selection, and the
  // view reports a right-click on a row through the actions below, which the
  // store turns into an open menu.
  const openMenu = useContextMenuStore((s) => s.openMenu);
  const closeMenu = useContextMenuStore((s) => s.closeMenu);
  const moveHighlight = useContextMenuStore((s) => s.moveHighlight);
  const activateMenuItem = useContextMenuStore((s) => s.activate);

  // A right-click on a row opens the menu over the selection. The convention, the
  // same one Finder and VSCode use: a right-click on an unselected row selects it
  // (sole selection, and the cursor moves to it), then the menu opens over that
  // one row; a right-click on a row that is already part of a selection leaves the
  // selection alone, and the menu opens over the whole selection. The selection is
  // read from the store at the moment of the click, so the menu always acts on the
  // selection as it stands, never on a stale snapshot.
  const handleRowContextMenu = (path: string, x: number, y: number) => {
    const { selectedPaths: current, select: selectRow } = useSelectionStore.getState();
    let targets: string[];
    if (current.has(path)) {
      // The row is already part of the selection: the menu acts on the whole
      // selection, the same rows the selection highlights.
      targets = [...current];
    } else {
      // The row is not selected: a right-click selects just that row, the way a
      // plain click does, and the menu acts on it alone.
      selectRow(path);
      targets = [path];
    }
    openMenu(targets, { x, y });
  };

  // The visible rows, in the order they are listed: the domain the cursor
  // walks and the range selection grows over, the same domain the panel paints.
  const visibleOrder = entries.map((entry) => entry.path);

  // A terminal resize re-lays-out and repaints, but it never reconfigures the
  // image renderables, so on terminals that do not re-emit image data across a
  // full repaint (iTerm2) the icons stay unpainted. A plain re-render cannot fix
  // this either: the reconciler only calls the `source` setter on a *different*
  // reference, and the icon PNGs are memoized by reference. To force the icons to
  // repaint without unmounting anything, a debounced resize bumps the repaint
  // token, which invalidates the icon cache and hands `<image>` a fresh source
  // reference; the reconciler's reference-equality check sees the change and the
  // `source` setter reconfigures (re-decodes / re-uploads) the image. Every
  // piece of panel state survives, because nothing is ever torn down.
  useOnResize(() => {
    if (settleRef.current !== null) {
      clearTimeout(settleRef.current);
    }
    settleRef.current = setTimeout(() => {
      settleRef.current = null;
      bumpRepaint();
    }, RESIZE_SETTLE_MS);
  });

  // Cancel the pending settle timer when the view unmounts.
  useEffect(() => {
    return () => {
      if (settleRef.current !== null) {
        clearTimeout(settleRef.current);
      }
    };
  }, []);

  // The keyboard model, routed here rather than in the panel: the panel stays
  // presentational and the view decides what each key means, the same way it
  // decides what a click means. Three gates decide where a key goes, in order:
  //
  //  - the menu bar: while its dropdown is open it is modal and owns the
  //    keyboard, so the arrows move its highlight, Enter activates, and Escape
  //    closes, and no key reaches the panels beneath it (the routing itself
  //    lives in the app's global handler, so this view only has to yield);
  //  - the context menu: while it is open it is modal and owns the keyboard, so
  //    the arrows move its highlight, Enter activates, and Escape closes, and no
  //    key reaches the panels beneath it;
  //  - the focus store: when the menus are closed, the tree only acts on keys
  //    while it holds focus; when the editor holds it, the very same keys type
  //    into the buffer instead.
  //
  // The tree's model is one-shot, with no "extend mode" to enter or leave: the
  // arrows move the cursor and leave the selection alone, while Space, the range
  // key, and select-all act on the selection. A modifier held on an arrow is never
  // required — the dedicated keys (Space, v, a, Enter) carry the whole model,
  // the way a mouse's modifier keys carry it, so the two input devices drive one
  // shared state.
  useKeyboard((key) => {
    // The menu bar's dropdown is modal: while it is open, it owns the keyboard,
    // and the keys below never run. The app's global handler routes the arrows,
    // Enter, and Escape to the menu, so this view only has to yield — every key
    // is consumed here, and nothing leaks into the panels beneath it.
    if (isMenuBarOpen()) {
      key.preventDefault();
      return;
    }

    // The context menu is modal: while it is open, it owns the keyboard, and the
    // keys below never run. The arrows move the highlight, Enter activates the
    // highlighted option, and Escape closes the menu; every other key is consumed,
    // so nothing leaks into the panels beneath it.
    if (isContextMenuOpen()) {
      switch (key.name) {
        case "up":
          moveHighlight(-1);
          break;
        case "down":
          moveHighlight(1);
          break;
        case "return":
        case "linefeed":
          activateMenuItem();
          break;
        case "escape":
          closeMenu();
          break;
      }
      key.preventDefault();
      return;
    }

    if (focused !== "tree") return;

    let handled = true;

    switch (key.name) {
      case "up":
        moveCursor(-1, visibleOrder);
        break;
      case "down":
        moveCursor(1, visibleOrder);
        break;
      case "home":
        if (visibleOrder.length > 0) setCursor(visibleOrder[0]);
        break;
      case "end":
        if (visibleOrder.length > 0) setCursor(visibleOrder[visibleOrder.length - 1]);
        break;
      case "space":
        if (cursorPath !== null) toggle(cursorPath);
        break;
      case "v":
        if (cursorPath !== null) extend(cursorPath, visibleOrder);
        break;
      case "a":
        selectAll(visibleOrder);
        break;
      case "escape":
        clear();
        break;
      case "return":
      case "linefeed": {
        // Activate the cursor row: a directory toggles open or closed, a file
        // opens in the editor. The row's kind decides, read from the entry the
        // cursor names, the same domain the panel lists.
        if (cursorPath !== null) {
          const entry = entries.find((e) => e.path === cursorPath);
          if (entry?.isDirectory) toggleDirectory(cursorPath);
          else if (entry) open(cursorPath);
        }
        break;
      }
      default:
        handled = false;
        break;
    }

    // A handled key belongs to the tree, so it is stopped here: the renderable
    // handlers below (the editor's textarea) never see it.
    if (handled) {
      key.preventDefault();
    }
  });

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="row"
      gap={PANEL_GAP}
      backgroundColor={palette.background}
    >
      {/* Left: the live file tree */}
      <FileTreePanel
        entries={entries}
        openPaths={openPaths}
        selectedPaths={selectedPaths}
        cursorPath={cursorPath}
        onToggle={toggleDirectory}
        onOpen={open}
        onRowClick={(path, modifiers) => {
          if (modifiers.ctrl) toggle(path);
          else if (modifiers.shift) extend(path, visibleOrder);
          else select(path);
        }}
        onRowContextMenu={handleRowContextMenu}
        width={TREE_PANEL_WIDTH}
        focused={focused === "tree"}
        onSelect={() => setFocus("tree")}
      />

      {/* Right: the code editor, one tab per open file */}
      <CodeEditorPanel
        focused={focused === "editor"}
        tabs={tabs}
        activePath={activePath}
        scrollOffsets={scrollOffsets}
        onActivate={activate}
        onClose={close}
        onContent={(content) => {
          if (activePath !== null) setContent(activePath, content);
        }}
        onScrollOffset={setScrollOffset}
        onSelect={() => setFocus("editor")}
      />

      {/*
        The context menu: a modal overlay that renders above both panels, anchored
        at the pointer. It reads its state — whether it is open, where it is
        anchored, which option is highlighted — from the context-menu store, and
        reports an activation, a highlight, or a close through the store's actions.
        When it is closed it renders nothing, so the panels beneath it keep
        receiving the pointer.
      */}
      <ContextMenu />
    </box>
  );
}