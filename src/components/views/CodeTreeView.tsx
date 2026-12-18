/**
 * The "code tree" view: two panels arranged horizontally — a file tree on the
 * left and a code editor on the right.
 *
 * The tree is a live browser over the project's root folder: it lists the real
 * files and directories, opens and closes folders, and updates as the filesystem
 * changes. The editor is still an indicator — it shows a static sample rather
 * than a real buffer. The layout is a flex row, so the two panes split the
 * terminal width; the tree is given a fixed, narrower width than the editor.
 *
 * Focus and the editor buffer both live in Zustand stores, the single source of
 * truth: the view reads the focused panel from the focus store and the buffer
 * from the editor store, and passes them down to each panel as props. Each
 * panel reports a click via its `onSelect` callback, and the view turns that
 * into a focus change.
 */
import { useEffect, useRef } from "react";
import { useOnResize } from "@opentui/react";
import { CodeEditorPanel } from "../ui-elements/CodeEditorPanel";
import { FileTreePanel } from "../ui-elements/FileTreePanel";
import { useDirectoryTree } from "../../utils/fs-tree";
import { useFocusStore } from "../../store/focus";
import { useEditorBuffer } from "../../store/editor";
import { palette } from "../../theme";
import { bumpRepaint } from "../../utils/repaint";

/**
 * Fixed width of the file-tree panel. A sidebar should have a predictable width
 * rather than scaling away on large terminals; this fits the longest name plus
 * its icon and indent without truncation.
 */
const TREE_PANEL_WIDTH = 32;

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
 * The view reads the focused panel and the editor buffer from the stores and
 * passes them down to each panel as props. Clicking a panel gives it focus; the
 * previously focused panel loses it.
 */
export function CodeTreeView() {
  const focused = useFocusStore((s) => s.focused);
  const setFocus = useFocusStore((s) => s.setFocus);
  const { content, filetype } = useEditorBuffer();
  const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The tree's live contents, sourced from the directory-tree store. The store
  // owns which directories are open and what each contains, and it re-reads a
  // directory whenever the filesystem reports a change, so the rows below are
  // always current without the view polling the disk.
  const { entries, openPaths, toggle } = useDirectoryTree();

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

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="row"
      gap={1}
      backgroundColor={palette.background}
    >
      {/* Left: the live file tree */}
      <FileTreePanel
        entries={entries}
        openPaths={openPaths}
        onToggle={toggle}
        width={TREE_PANEL_WIDTH}
        focused={focused === "tree"}
        onSelect={() => setFocus("tree")}
      />

      {/* Right: code editor indicator */}
      <CodeEditorPanel
        focused={focused === "editor"}
        content={content}
        filetype={filetype}
        onSelect={() => setFocus("editor")}
      />
    </box>
  );
}