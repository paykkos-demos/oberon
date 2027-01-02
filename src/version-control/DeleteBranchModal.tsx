import { Modal } from "../shared/Modal";
import { palette } from "../shared/theme";
import { deletionTexts } from "./branch-text";
import { useBranchPickerStore } from "./branch-picker-store";

interface DeleteBranchModalProps {
  onDelete: () => void;
  onClose: () => void;
}

/** Asks before a branch is deleted, and says what would be lost. */
export function DeleteBranchModal({ onDelete, onClose }: DeleteBranchModalProps) {
  const { deletion, work } = useBranchPickerStore();
  if (!deletion) return null;
  const { branch, ownCommits } = deletion;
  const isDeleting = work === "deleting";
  const [question, loss] = deletionTexts(branch, ownCommits);

  return (
    <Modal
      label={branch.isRemote ? "delete remote branch" : "delete local branch"}
      buttons={[
        { label: isDeleting ? "Deleting…" : "Delete", disabled: isDeleting || ownCommits === "counting", onActivate: onDelete },
        // A remote can take long to answer.
        { label: "Abort", isDefault: true, isCancel: true, disabled: isDeleting && !branch.isRemote, onActivate: onClose },
      ]}
    >
      <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
        {question}
      </text>
      <text fg={ownCommits === 0 ? palette.textDim : palette.gitModified} wrapMode="word" flexShrink={0} selectable={false}>
        {loss}
      </text>
    </Modal>
  );
}
