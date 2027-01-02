import { useMemo } from "react";
import { agentActivity } from "../agent/agent-activity";
import { useAgentStore } from "../agent/agent-store";
import { useConversationStore } from "../agent/conversation-store";
import { ModelMenu } from "../agent/ModelMenu";
import { useEditorStore } from "../editor/editor-store";
import { FileTree } from "../file-tree/FileTree";
import { handleEmptyClick, handleRowClick, openRowContextMenu } from "../file-tree/row-mouse";
import { useSelectionStore } from "../file-tree/selection-store";
import { useTreeStore } from "../file-tree/tree-store";
import { isAgentMode, useNavigationStore } from "../navigation/navigation-store";
import { COLLAPSED_WIDTH, NavigationPanel } from "../navigation/NavigationPanel";
import { countResults, useSearchResultStore } from "../search/search-result-store";
import { useAppArea } from "../shared/app-area";
import { PanelDivider } from "../shared/PanelDivider";
import { palette } from "../shared/theme";
import { useChangeGroupsStore } from "../version-control/change-groups-store";
import { changeFinder, pathOfChange } from "../version-control/change-of-file";
import { changeRows, fileKeys, type FileChangeRow } from "../version-control/change-rows";
import { handleChangeClick, handleEmptyChangeClick, useChangeSelectionStore } from "../version-control/change-selection";
import { ChangesView } from "../version-control/ChangesView";
import { noBranchText } from "../version-control/git-status";
import { useGitErrors } from "../version-control/use-git-errors";
import { useGitStatus } from "../version-control/use-git-status";
import { AgentArea } from "./AgentArea";
import { AgentTab } from "./AgentTab";
import { runChangeAction } from "./change-files";
import { openCommit } from "./commit-changes";
import { EditorArea } from "./EditorArea";
import { useFocusStore } from "./focus-store";
import { fitNavigationWidth } from "../shared/layout";
import { SearchTab } from "./SearchTab";
import { StatusBar } from "./StatusBar";
import { openBranchPicker } from "./pick-branch";
import { useNavigationWidthStore } from "./navigation-width-store";
import { useCodeTreeKeys } from "./use-code-tree-keys";
import { usePixelSize } from "./use-pixel-size";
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
  const { margin, width } = useAppArea();
  const isCollapsed = navigation.activeTab === null;
  const navigationWidth = isCollapsed ? COLLAPSED_WIDTH : fitNavigationWidth(wantedWidth, width);
  const contentWidth = Math.max(0, width - navigationWidth);
  const isAgent = isAgentMode(navigation);

  const connection = useAgentStore();
  // Only the result counts, so new text of the agent does not render this view.
  const activity = useConversationStore((conversation) => agentActivity(conversation, connection));

  const resultCount = useSearchResultStore(countResults);

  const git = useGitStatus(tree.root);
  useGitErrors(git);
  const changeGroups = useChangeGroupsStore();
  const changeSelection = useChangeSelectionStore();
  const { rows, order } = useMemo(() => {
    const rows = changeRows(git, changeGroups.collapsed);
    return { rows, order: fileKeys(rows) };
  }, [git, changeGroups.collapsed]);
  const changeOf = useMemo(() => changeFinder(tree.root, git), [tree.root, git]);
  const treeOrder = useMemo(() => tree.entries.map((entry) => entry.path), [tree.entries]);

  useRepaintAfterResize();
  usePixelSize();
  useVisibleSelection(useSelectionStore, treeOrder);
  useVisibleSelection(useChangeSelectionStore, order);
  const sourceOf = ({ inGroup, change }: FileChangeRow) => ({ group: inGroup, path: change.path, file: pathOfChange(tree.root, change.path) });
  useCodeTreeKeys(order, (key) => {
    const row = rows.find((each) => each.key === key);
    if (row && "change" in row) editor.openChanges(sourceOf(row));
  });
  useTreeFollowsTab(editor.tabs, editor.activePath, editor.peekPath);

  return (
    <box width="100%" height="100%" flexDirection="column" backgroundColor={palette.background}>
      <box flexDirection="row" flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0}>
        <NavigationPanel
          width={navigationWidth}
          focused={focused === "navigation"}
          activeTab={navigation.activeTab}
          onToggle={navigation.toggle}
          onSelect={() => setFocus("navigation")}
          counts={{ search: resultCount, "version-control": git.fileCount }}
          agentActivity={activity}
          contents={{
            files: (
              <FileTree
                entries={tree.entries}
                openPaths={tree.openPaths}
                selectedPaths={treeSelection.selected}
                cursorPath={treeSelection.cursor}
                revealed={treeSelection.revealed}
                changeOf={changeOf}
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
                emptyText={git.branch === null ? noBranchText(git.error) : "no changes"}
                selected={changeSelection.selected}
                cursor={changeSelection.cursor}
                focused={focused === "navigation"}
                onToggle={changeGroups.toggle}
                onRowClick={(key, modifiers) => handleChangeClick(key, modifiers, order)}
                onPeek={(row) => editor.peekChanges(sourceOf(row))}
                onOpen={(row) => editor.openChanges(sourceOf(row))}
                onAction={runChangeAction}
                onCommit={git.branch === null ? undefined : () => void openCommit()}
                onEmptyClick={handleEmptyChangeClick}
                onSelect={() => setFocus("navigation")}
              />
            ),
            agent: <AgentTab active={isAgent} />,
          }}
        />
        {!isCollapsed && (
          <PanelDivider orientation="vertical" onDrag={(x) => setNavigationWidth(fitNavigationWidth(x - margin, width))} />
        )}
        {/* Both stay mounted, so each keeps its text, caret and scroll position. */}
        <box flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0} visible={!isAgent}>
          <EditorArea
            width={contentWidth}
            focused={focused === "editor"}
            git={git}
            changeOf={changeOf}
            onSelect={() => setFocus("editor")}
          />
        </box>
        <box flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0} visible={isAgent}>
          <AgentArea width={contentWidth} isShown={isAgent} />
        </box>
      </box>
      <StatusBar branch={git.branch} folder={tree.root} error={git.error} isRead={git.isRead} onBranch={openBranchPicker} />
      <ModelMenu />
    </box>
  );
}
