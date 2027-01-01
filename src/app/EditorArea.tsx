import { CodeEditorPanel } from "../editor/CodeEditorPanel";
import { useEditorStore } from "../editor/editor-store";
import { useTreeStore } from "../file-tree/tree-store";
import { findDefinition } from "../language/find-definition";
import { findInfo } from "../language/find-info";
import { useOverlayStore } from "../shared/overlay-store";
import type { ChangeKind } from "../version-control/parse-status";
import { closeTab } from "./leave-files";
import { openUrl } from "./open-url";
import { suggest } from "./suggest";

interface EditorAreaProps {
  width: number;
  focused: boolean;
  changeOf: (path: string) => ChangeKind | undefined;
  onSelect: () => void;
}

/** Connects the code editor to its store and the language server. */
export function EditorArea({ width, focused, changeOf, onSelect }: EditorAreaProps) {
  const editor = useEditorStore();
  const isCovered = useOverlayStore(({ overlays }) => overlays.length > 0);
  const root = useTreeStore((state) => state.root);

  return (
    <CodeEditorPanel
      width={width}
      focused={focused}
      tabs={editor.tabs}
      activePath={editor.activePath}
      peekPath={editor.peekPath}
      changeOf={changeOf}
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
      findDefinition={(path, position) => findDefinition(root, useEditorStore.getState().tabs, path, position)}
      findSuggestions={suggest}
      findInfo={(path, position) => findInfo(root, useEditorStore.getState().tabs, path, position)}
      isCovered={isCovered}
      onOpenDefinition={editor.openAt}
      onSelect={onSelect}
    />
  );
}
