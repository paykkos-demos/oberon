import { FileListModal } from "../editor/FileListModal";
import { trashName } from "../file-tree/trash";
import { pathOfChange } from "./change-of-file";
import { useRevertStore } from "./revert-store";

interface RevertModalProps {
  root: string;
  onRevert: () => void;
  onClose: () => void;
}

const files = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "file" : "files"}`;

/** Asks before changes are undone, and says which of them are lost. */
export function RevertModal({ root, onRevert, onClose }: RevertModalProps) {
  const { changes, isReverting } = useRevertStore();
  const added = changes.filter(({ kind }) => kind === "untracked").length;
  const known = changes.length - added;
  const text = [
    known > 0 && `Undo the changes in ${files(known)}? They are lost for good. What is in Staged stays.`,
    added > 0 && `${known > 0 ? "Also move" : "Move"} ${files(added)} that git does not know yet to the ${trashName()}${known > 0 ? "." : "?"}`,
  ].filter((part) => part !== false);

  return (
    <FileListModal
      label="revert changes"
      text={text.join(" ")}
      paths={changes.map(({ path }) => pathOfChange(root, path))}
      root={root}
      buttons={[
        { label: isReverting ? "Reverting…" : "Revert", disabled: isReverting, onActivate: onRevert },
        { label: "Abort", isDefault: true, isCancel: true, disabled: isReverting, onActivate: onClose },
      ]}
    />
  );
}
