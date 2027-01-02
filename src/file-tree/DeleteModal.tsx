import { Modal } from "../shared/Modal";
import { PathList } from "../shared/PathList";
import { palette } from "../shared/theme";
import { useDeleteStore } from "./delete-store";
import { trashName } from "./trash";

interface DeleteModalProps {
  /** The names of the tabs that stay open, because their text was changed. */
  changedTabs: readonly string[];
  onDelete: () => void;
}

/** Shows everything that would be deleted, and asks whether to do it. */
export function DeleteModal({ changedTabs, onDelete }: DeleteModalProps) {
  const { rows, width, isListed, isDeleting, error, close } = useDeleteStore();
  const count = `${rows.length.toLocaleString("en")} ${rows.length === 1 ? "item" : "items"}`;
  const question = isDeleting
    ? `Moving ${count} to the ${trashName()}…`
    : isListed
      ? `Move ${count} to the ${trashName()}?`
      : `Reading the folders, ${count} so far…`;

  return (
    <Modal
      label="delete"
      buttons={[
        // Preselected, because the trash keeps everything.
        { label: "Delete", isDefault: true, disabled: !isListed || isDeleting, onActivate: onDelete },
        { label: "Abort", isCancel: true, disabled: isDeleting, onActivate: close },
      ]}
    >
      <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
        {question}
      </text>
      <PathList rows={rows} width={width} />
      {changedTabs.length > 0 && (
        <text fg={palette.gitModified} wrapMode="word" flexShrink={0} selectable={false}>
          {`Stays open with your unsaved changes: ${changedTabs.join(", ")}`}
        </text>
      )}
      {error !== null && (
        <text fg={palette.gitDeleted} wrapMode="word" flexShrink={0} selectable={false}>
          {error}
        </text>
      )}
    </Modal>
  );
}
