import { FileListModal } from "../editor/FileListModal";
import { useEditorStore } from "../editor/editor-store";
import { isUnsaved } from "../editor/editor-tab";
import { useUnsavedStore, type LeaveReason } from "../editor/unsaved-store";
import { discardAndLeave, saveAndLeave } from "./leave-files";

const WHAT: Record<LeaveReason, string> = {
  exit: "you quit Oberon",
  "close tab": "the tab closes",
  "open folder": "the other folder opens",
};

/** Lists the files that would lose their changes, and asks what to do with them. */
export function UnsavedModal({ root }: { root: string }) {
  const { question, error, close } = useUnsavedStore();
  const tabs = useEditorStore((state) => state.tabs);
  if (!question) return null;
  const { reason, paths } = question;
  // Some may have been saved by a try that failed for others.
  const left = tabs.filter((tab) => paths.includes(tab.path) && isUnsaved(tab)).map((tab) => tab.path);
  const isOne = left.length === 1;
  return (
    <FileListModal
      label="unsaved changes"
      text={`${isOne ? "1 file has" : `${left.length} files have`} unsaved changes, which are lost if ${WHAT[reason]} without saving ${isOne ? "it" : "them"}.`}
      paths={left}
      root={root}
      error={error}
      buttons={[
        { label: isOne ? "Save" : "Save all", isDefault: true, onActivate: saveAndLeave },
        { label: "Don't save", onActivate: discardAndLeave },
        { label: "Abort", isCancel: true, onActivate: close },
      ]}
    />
  );
}
