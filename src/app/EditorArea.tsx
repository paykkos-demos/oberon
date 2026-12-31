import { CodeEditorPanel } from "../editor/CodeEditorPanel";
import { useEditorStore } from "../editor/editor-store";
import { useTreeStore } from "../file-tree/tree-store";
import { findDefinition } from "../language/find-definition";
import { openUrl } from "./open-url";

interface EditorAreaProps {
  width: number;
  focused: boolean;
  onSelect: () => void;
}

/** Connects the code editor to its store and the language server. */
export function EditorArea({ width, focused, onSelect }: EditorAreaProps) {
  const editor = useEditorStore();
  const root = useTreeStore((state) => state.root);

  return (
    <CodeEditorPanel
      width={width}
      focused={focused}
      tabs={editor.tabs}
      activePath={editor.activePath}
      peekPath={editor.peekPath}
      scrollOffsets={editor.scrollOffsets}
      carets={editor.carets}
      onActivate={editor.activate}
      onKeep={editor.keep}
      onClose={editor.close}
      onContent={(content, carets) => {
        if (editor.activePath !== null) editor.setContent(editor.activePath, content, carets);
      }}
      onHistoryStep={editor.stepHistory}
      restored={editor.restored}
      onRestored={editor.clearRestored}
      onScrollOffset={editor.setScrollOffset}
      onCaret={editor.setCaret}
      onOpenLink={openUrl}
      reveal={editor.reveal}
      onRevealed={editor.clearReveal}
      findDefinition={(path, position) => findDefinition(root, useEditorStore.getState().tabs, path, position)}
      onOpenDefinition={editor.openAt}
      onSelect={onSelect}
    />
  );
}
