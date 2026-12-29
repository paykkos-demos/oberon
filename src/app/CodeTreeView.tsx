import { CodeEditorPanel } from "../editor/CodeEditorPanel";
import { useEditorStore } from "../editor/editor-store";
import { FileTreePanel } from "../file-tree/FileTreePanel";
import { handleRowClick, openRowContextMenu } from "../file-tree/row-mouse";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";
import { ContextMenu } from "../menus/ContextMenu";
import { palette } from "../shared/theme";
import { useFocusStore } from "./focus-store";
import { PANEL_GAP, TREE_PANEL_WIDTH } from "../shared/layout";
import { openUrl } from "./open-url";
import { useCodeTreeKeys } from "./use-code-tree-keys";
import { useRepaintAfterResize } from "./use-repaint-after-resize";

export function CodeTreeView() {
  const { focused, setFocus } = useFocusStore();
  const tree = useTreeStore();
  const { selectedPaths, cursorPath } = useSelectionStore();
  const editor = useEditorStore();

  useRepaintAfterResize();
  useCodeTreeKeys();

  return (
    <box width="100%" height="100%" flexDirection="row" gap={PANEL_GAP} backgroundColor={palette.background}>
      <FileTreePanel
        entries={tree.entries}
        openPaths={tree.openPaths}
        selectedPaths={selectedPaths}
        cursorPath={cursorPath}
        width={TREE_PANEL_WIDTH}
        focused={focused === "tree"}
        onToggle={tree.toggle}
        onOpen={editor.open}
        onRowClick={handleRowClick}
        onRowContextMenu={openRowContextMenu}
        onSelect={() => setFocus("tree")}
      />
      <CodeEditorPanel
        focused={focused === "editor"}
        tabs={editor.tabs}
        activePath={editor.activePath}
        scrollOffsets={editor.scrollOffsets}
        carets={editor.carets}
        onActivate={editor.activate}
        onClose={editor.close}
        onContent={(content) => {
          if (editor.activePath !== null) editor.setContent(editor.activePath, content);
        }}
        onScrollOffset={editor.setScrollOffset}
        onCaret={editor.setCaret}
        onOpenLink={openUrl}
        onSelect={() => setFocus("editor")}
      />
      <ContextMenu />
    </box>
  );
}
