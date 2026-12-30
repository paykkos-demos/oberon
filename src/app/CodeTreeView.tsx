import { useTerminalDimensions } from "@opentui/react";
import { CodeEditorPanel } from "../editor/CodeEditorPanel";
import { useEditorStore } from "../editor/editor-store";
import { FileTreePanel } from "../file-tree/FileTreePanel";
import { findDefinition } from "../language/find-definition";
import { handleRowClick, openRowContextMenu } from "../file-tree/row-mouse";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";
import { ContextMenu } from "../menus/ContextMenu";
import { palette } from "../shared/theme";
import { useFocusStore } from "./focus-store";
import { DIVIDER_WIDTH, fitTreeWidth } from "../shared/layout";
import { openUrl } from "./open-url";
import { PanelDivider } from "./PanelDivider";
import { useTreeWidthStore } from "./tree-width-store";
import { useCodeTreeKeys } from "./use-code-tree-keys";
import { useRepaintAfterResize } from "./use-repaint-after-resize";
import { useTreeFollowsTab } from "./use-tree-follows-tab";

export function CodeTreeView() {
  const { focused, setFocus } = useFocusStore();
  const tree = useTreeStore();
  const { selectedPaths, cursorPath, revealed } = useSelectionStore();
  const editor = useEditorStore();
  const { treeWidth: wantedTreeWidth, setTreeWidth } = useTreeWidthStore();
  const { width } = useTerminalDimensions();
  const treeWidth = fitTreeWidth(wantedTreeWidth, width);

  useRepaintAfterResize();
  useCodeTreeKeys();
  useTreeFollowsTab(editor.activePath, editor.peekPath);

  return (
    <box width="100%" height="100%" flexDirection="row" backgroundColor={palette.background}>
      <FileTreePanel
        entries={tree.entries}
        openPaths={tree.openPaths}
        selectedPaths={selectedPaths}
        cursorPath={cursorPath}
        revealed={revealed}
        width={treeWidth}
        focused={focused === "tree"}
        onToggle={tree.toggle}
        onOpen={editor.open}
        onPeek={editor.peek}
        onRowClick={handleRowClick}
        onRowContextMenu={openRowContextMenu}
        onSelect={() => setFocus("tree")}
      />
      <PanelDivider onDrag={(x) => setTreeWidth(fitTreeWidth(x, width))} />
      <CodeEditorPanel
        width={Math.max(0, width - treeWidth - DIVIDER_WIDTH)}
        focused={focused === "editor"}
        tabs={editor.tabs}
        activePath={editor.activePath}
        peekPath={editor.peekPath}
        scrollOffsets={editor.scrollOffsets}
        carets={editor.carets}
        onActivate={editor.activate}
        onKeep={editor.keep}
        onClose={editor.close}
        onContent={(content) => {
          if (editor.activePath !== null) editor.setContent(editor.activePath, content);
        }}
        onScrollOffset={editor.setScrollOffset}
        onCaret={editor.setCaret}
        onOpenLink={openUrl}
        reveal={editor.reveal}
        onRevealed={editor.clearReveal}
        findDefinition={(path, position) => findDefinition(tree.root, useEditorStore.getState().tabs, path, position)}
        onOpenDefinition={editor.openAt}
        onSelect={() => setFocus("editor")}
      />
      <ContextMenu />
    </box>
  );
}
