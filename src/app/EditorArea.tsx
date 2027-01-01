import { CodeEditorPanel } from "../editor/CodeEditorPanel";
import type { ChangeSource } from "../changes/change-tab";
import { useFileDiff } from "../changes/use-file-diff";
import { useEditorStore } from "../editor/editor-store";
import { fileTabs } from "../editor/editor-tab";
import { useTreeStore } from "../file-tree/tree-store";
import { findDefinition } from "../language/find-definition";
import { findInfo } from "../language/find-info";
import { useOverlayStore } from "../shared/overlay-store";
import type { ChangeOf } from "../version-control/change-of-file";
import type { FolderGitStatus } from "../version-control/use-git-status";
import { closeTab } from "./leave-files";
import { openUrl } from "./open-url";
import { suggest } from "./suggest";

interface EditorAreaProps {
  width: number;
  focused: boolean;
  git: FolderGitStatus;
  changeOf: ChangeOf;
  onSelect: () => void;
}

const openFiles = () => fileTabs(useEditorStore.getState().tabs);

/** Connects the code editor to its store and the language server. */
export function EditorArea({ width, focused, git, changeOf, onSelect }: EditorAreaProps) {
  const editor = useEditorStore();
  const isCovered = useOverlayStore(({ overlays }) => overlays.length > 0);
  const root = useTreeStore((state) => state.root);

  // From the status of now, because staging or renaming the file can change how it has to be read.
  const changeIn = ({ group, path }: ChangeSource) => git[group].find((change) => change.path === path);
  const active = editor.tabs.find((tab) => tab.path === editor.activePath);
  useFileDiff({
    root,
    tab: active?.changes ? active.path : null,
    group: active?.changes?.group,
    change: active?.changes && changeIn(active.changes),
    isRead: git.isRead,
    onDiff: editor.setDiff,
  });

  return (
    <CodeEditorPanel
      width={width}
      focused={focused}
      tabs={editor.tabs}
      activePath={editor.activePath}
      peekPath={editor.peekPath}
      changeOf={(tab) => (tab.changes ? changeIn(tab.changes)?.kind : changeOf(tab.path))}
      scrollOffsets={editor.scrollOffsets}
      carets={editor.carets}
      folds={editor.folds}
      onActivate={editor.activate}
      onKeep={editor.keep}
      onClose={closeTab}
      onContent={(content, carets) => {
        if (editor.activePath !== null) editor.setContent(editor.activePath, content, carets);
      }}
      onHistoryStep={editor.stepHistory}
      restored={editor.restored}
      onRestored={editor.clearRestored}
      onScrollOffset={editor.setScrollOffset}
      onCaret={editor.setCaret}
      onFolds={editor.setFolds}
      onPicture={editor.setPicture}
      onOpenLink={openUrl}
      reveal={editor.reveal}
      onRevealed={editor.clearReveal}
      findDefinition={(path, position) => findDefinition(root, openFiles(), path, position)}
      findSuggestions={suggest}
      findInfo={(path, position) => findInfo(root, openFiles(), path, position)}
      isCovered={isCovered}
      onOpenDefinition={editor.openAt}
      onSelect={onSelect}
    />
  );
}
