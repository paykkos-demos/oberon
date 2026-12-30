import { useMemo } from "react";
import { useTerminalDimensions } from "@opentui/react";
import { CodeEditorPanel } from "../editor/CodeEditorPanel";
import { useEditorStore } from "../editor/editor-store";
import { FileTree } from "../file-tree/FileTree";
import { findDefinition } from "../language/find-definition";
import { handleEmptyClick, handleRowClick, openRowContextMenu } from "../file-tree/row-mouse";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";
import { ContextMenu } from "../menus/ContextMenu";
import { useNavigationStore } from "../navigation/navigation-store";
import { COLLAPSED_WIDTH, NavigationPanel } from "../navigation/NavigationPanel";
import { palette } from "../shared/theme";
import { useChangeGroupsStore } from "../version-control/change-groups-store";
import { changeRows, fileKeys } from "../version-control/change-rows";
import { handleChangeClick, handleEmptyChangeClick, useChangeSelectionStore } from "../version-control/change-selection";
import { ChangesView } from "../version-control/ChangesView";
import { useGitStatus } from "../version-control/use-git-status";
import { useFocusStore } from "./focus-store";
import { DIVIDER_WIDTH, fitNavigationWidth } from "../shared/layout";
import { openUrl } from "./open-url";
import { PanelDivider } from "./PanelDivider";
import { SearchTab } from "./SearchTab";
import { StatusBar } from "./StatusBar";
import { useNavigationWidthStore } from "./navigation-width-store";
import { useCodeTreeKeys } from "./use-code-tree-keys";
import { useRepaintAfterResize } from "./use-repaint-after-resize";
import { useTreeFollowsTab } from "./use-tree-follows-tab";
import { useVisibleSelection } from "./use-visible-selection";

export function CodeTreeView() {
  const { focused, setFocus } = useFocusStore();
  const navigation = useNavigationStore();
  const tree = useTreeStore();
  const treeSelection = useSelectionStore();
  const editor = useEditorStore();
  const { navigationWidth: wantedWidth, setNavigationWidth } = useNavigationWidthStore();
  const { width } = useTerminalDimensions();
  const isCollapsed = navigation.activeTab === null;
  const navigationWidth = isCollapsed ? COLLAPSED_WIDTH : fitNavigationWidth(wantedWidth, width);

  const git = useGitStatus(tree.root);
  const changeGroups = useChangeGroupsStore();
  const changeSelection = useChangeSelectionStore();
  const { rows, order } = useMemo(() => {
    const rows = changeRows(git, changeGroups.collapsed);
    return { rows, order: fileKeys(rows) };
  }, [git, changeGroups.collapsed]);
  const treeOrder = useMemo(() => tree.entries.map((entry) => entry.path), [tree.entries]);

  useRepaintAfterResize();
  useVisibleSelection(useSelectionStore, treeOrder);
  useVisibleSelection(useChangeSelectionStore, order);
  useCodeTreeKeys(order);
  useTreeFollowsTab(editor.activePath, editor.peekPath);

  return (
    <box width="100%" height="100%" flexDirection="column" backgroundColor={palette.background}>
      <box flexDirection="row" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
        <NavigationPanel
          width={navigationWidth}
          focused={focused === "navigation"}
          activeTab={navigation.activeTab}
          onToggle={navigation.toggle}
          onSelect={() => setFocus("navigation")}
          changeCount={git.fileCount}
          contents={{
            files: (
              <FileTree
                entries={tree.entries}
                openPaths={tree.openPaths}
                selectedPaths={treeSelection.selected}
                cursorPath={treeSelection.cursor}
                revealed={treeSelection.revealed}
                focused={focused === "navigation"}
                onToggle={tree.toggle}
                onOpen={editor.open}
                onPeek={editor.peek}
                onRowClick={handleRowClick}
                onRowContextMenu={openRowContextMenu}
                onEmptyClick={handleEmptyClick}
                onSelect={() => setFocus("navigation")}
              />
            ),
            search: (
              <SearchTab
                focused={focused === "navigation" && navigation.activeTab === "search"}
                onSelect={() => setFocus("navigation")}
              />
            ),
            "version-control": (
              <ChangesView
                rows={rows}
                isRepository={git.branch !== null}
                selected={changeSelection.selected}
                cursor={changeSelection.cursor}
                focused={focused === "navigation"}
                onToggle={changeGroups.toggle}
                onRowClick={(key, modifiers) => handleChangeClick(key, modifiers, order)}
                onEmptyClick={handleEmptyChangeClick}
                onSelect={() => setFocus("navigation")}
              />
            ),
          }}
        />
        {isCollapsed ? (
          <box width={DIVIDER_WIDTH} flexShrink={0} />
        ) : (
          <PanelDivider onDrag={(x) => setNavigationWidth(fitNavigationWidth(x, width))} />
        )}
        <CodeEditorPanel
          width={Math.max(0, width - navigationWidth - DIVIDER_WIDTH)}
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
      </box>
      <StatusBar branch={git.branch} />
      <ContextMenu />
    </box>
  );
}
