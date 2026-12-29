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

const RESIZE_SETTLE_MS = 100;

export function CodeTreeView() {
  const focused = useFocusStore((s) => s.focused);
  const setFocus = useFocusStore((s) => s.setFocus);

  const tabs = useEditorStore((s) => s.tabs);
  const activePath = useEditorStore((s) => s.activePath);
  const open = useEditorStore((s) => s.open);
  const activate = useEditorStore((s) => s.activate);
  const close = useEditorStore((s) => s.close);
  const setContent = useEditorStore((s) => s.setContent);
  const scrollOffsets = useEditorStore((s) => s.scrollOffsets);
  const setScrollOffset = useEditorStore((s) => s.setScrollOffset);
  const carets = useEditorStore((s) => s.carets);
  const setCaret = useEditorStore((s) => s.setCaret);

  const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { entries, openPaths, toggle: toggleDirectory } = useDirectoryTree();
  const selectedPaths = useSelectionStore((s) => s.selectedPaths);
  const cursorPath = useSelectionStore((s) => s.cursorPath);
  const select = useSelectionStore((s) => s.select);
  const extend = useSelectionStore((s) => s.extend);
  const toggle = useSelectionStore((s) => s.toggle);
  const clear = useSelectionStore((s) => s.clear);
  const moveCursor = useSelectionStore((s) => s.moveCursor);
  const setCursor = useSelectionStore((s) => s.setCursor);
  const selectAll = useSelectionStore((s) => s.selectAll);
  const openMenu = useContextMenuStore((s) => s.openMenu);
  const closeMenu = useContextMenuStore((s) => s.closeMenu);
  const moveHighlight = useContextMenuStore((s) => s.moveHighlight);
  const activateMenuItem = useContextMenuStore((s) => s.activate);
  const handleRowContextMenu = (path: string, x: number, y: number) => {
    const { selectedPaths: current, select: selectRow } = useSelectionStore.getState();
    let targets: string[];
    if (current.has(path)) {
      targets = [...current];
    } else {
      selectRow(path);
      targets = [path];
    }
    openMenu(targets, { x, y });
  };

  const visibleOrder = entries.map((entry) => entry.path);

  useOnResize(() => {
    if (settleRef.current !== null) {
      clearTimeout(settleRef.current);
    }
    settleRef.current = setTimeout(() => {
      settleRef.current = null;
      bumpRepaint();
    }, RESIZE_SETTLE_MS);
  });

  useEffect(() => {
    return () => {
      if (settleRef.current !== null) {
        clearTimeout(settleRef.current);
      }
    };
  }, []);

  useKeyboard((key) => {
    if (isMenuBarOpen()) {
      key.preventDefault();
      return;
    }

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

      <CodeEditorPanel
        focused={focused === "editor"}
        tabs={tabs}
        activePath={activePath}
        scrollOffsets={scrollOffsets}
        carets={carets}
        onActivate={activate}
        onClose={close}
        onContent={(content) => {
          if (activePath !== null) setContent(activePath, content);
        }}
        onScrollOffset={setScrollOffset}
        onCaret={setCaret}
        onSelect={() => setFocus("editor")}
      />
      <ContextMenu />
    </box>
  );
}