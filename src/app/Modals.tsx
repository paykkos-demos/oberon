import { useEffect, type ReactNode } from "react";
import { useConversationStore } from "../agent/conversation-store";
import { useModelMenuStore } from "../agent/model-menu-store";
import { openPermission } from "../agent/open-requests";
import { PermissionModal } from "../agent/PermissionModal";
import { changedTabsIn } from "../editor/close-tabs";
import { useConflictStore } from "../editor/conflict-store";
import { useEditorStore } from "../editor/editor-store";
import { useUnsavedStore } from "../editor/unsaved-store";
import { useDeleteStore } from "../file-tree/delete-store";
import { DeleteModal } from "../file-tree/DeleteModal";
import { useInfoStore } from "../file-tree/info-store";
import { InfoModal } from "../file-tree/InfoModal";
import { NewItemModal } from "../file-tree/NewItemModal";
import { useNewItemStore } from "../file-tree/new-item-store";
import { useTreeStore } from "../file-tree/tree-store";
import { useRenameStore } from "../file-tree/rename-store";
import { RenameModal } from "../file-tree/RenameModal";
import { useContextMenuStore } from "../menus/context-menu-store";
import { useMenuBarStore } from "../menus/menu-bar-store";
import { useErrorStore } from "../shared/error-store";
import { FileListModal } from "../editor/FileListModal";
import { Modal } from "../shared/Modal";
import { BranchPicker } from "../version-control/BranchPicker";
import { DeleteBranchModal } from "../version-control/DeleteBranchModal";
import { CommitModal } from "../version-control/CommitModal";
import { useCommitStore } from "../version-control/commit-store";
import { PushBranchModal } from "../version-control/PushBranchModal";
import { RevertModal } from "../version-control/RevertModal";
import { useRevertStore } from "../version-control/revert-store";
import { useBranchPickerStore } from "../version-control/branch-picker-store";
import { closeRevert, confirmRevert } from "./change-files";
import { closeCommit, confirmCommit } from "./commit-changes";
import { ConflictModal } from "./ConflictModal";
import { closeBranchPicker, fetchIntoPicker, selectBranch, switchToSelected } from "./pick-branch";
import { pullCurrent } from "./pull-current";
import { abortPush, askToPush, confirmPush } from "./push-selected";
import { abortDeletion, askToDelete, confirmDeletion } from "./remove-branch";
import { submitDelete } from "./submit-delete";
import { submitNewItem } from "./submit-new-item";
import { submitRename } from "./submit-rename";
import { UnsavedModal } from "./UnsavedModal";

/** The modals of the app. There is never more than one, except for the branch picker, which stays below another one. */
export function Modals() {
  const isPicking = useBranchPickerStore((state) => state.isOpen);
  const root = useTreeStore((state) => state.root);
  const modal = useTopModal();
  return (
    <>
      {isPicking && (
        <BranchPicker
          root={root}
          isCovered={modal !== null}
          onSelect={selectBranch}
          onDelete={(branch) => void askToDelete(branch)}
          onFetch={() => void fetchIntoPicker()}
          onPush={askToPush}
          onPull={() => void pullCurrent()}
          onSwitch={() => void switchToSelected()}
          onClose={closeBranchPicker}
        />
      )}
      {modal}
    </>
  );
}

function useTopModal(): ReactNode {
  const { items, isResetAsked, reset, askReset } = useConversationStore();
  const permission = openPermission(items);
  const { error, closeError } = useErrorStore();
  const isRenaming = useRenameStore((state) => state.target !== null);
  const isCreating = useNewItemStore((state) => state.target !== null);
  const deleted = useDeleteStore((state) => state.targets);
  const described = useInfoStore((state) => state.target);
  const isDeletingBranch = useBranchPickerStore((state) => state.deletion !== null);
  const isPushAsked = useBranchPickerStore((state) => state.push !== null);
  const isRevertAsked = useRevertStore((state) => state.changes.length > 0);
  const isCommitAsked = useCommitStore((state) => state.isOpen);
  const isLeaving = useUnsavedStore((state) => state.question !== null);
  const isConflict = useConflictStore((state) => state.paths.length > 0);
  const root = useTreeStore((state) => state.root);
  const tabs = useEditorStore((state) => state.tabs);
  const fileModal = isRenaming ? "rename" : isCreating ? "new item" : deleted.length > 0 ? "delete" : described !== null ? "info" : null;
  const shown = isLeaving
    ? "unsaved"
    : isResetAsked
      ? "reset"
      : permission
        ? "permission"
        : error
          ? "error"
          : isConflict
            ? "conflict"
            : fileModal;

  // A modal can come up at any time, also while a menu is open.
  useEffect(() => {
    if (shown === null) return;
    useMenuBarStore.getState().closeMenu();
    useContextMenuStore.getState().closeMenu();
    useModelMenuStore.getState().closeMenu();
  }, [shown]);

  // The first one, because quitting works while another modal is open.
  if (isLeaving) return <UnsavedModal root={root} />;
  if (isResetAsked) {
    return (
      <Modal
        key="reset"
        label="reset session"
        text="Are you sure? The agent forgets the whole conversation. Files that it changed stay as they are."
        buttons={[
          { label: "Yes", onActivate: reset },
          { label: "No", isDefault: true, isCancel: true, onActivate: () => askReset(false) },
        ]}
      />
    );
  }
  // The key clears the checkbox for the next request.
  if (permission) return <PermissionModal key={permission.id} permission={permission} />;
  if (error) {
    const buttons = [{ label: "OK", isDefault: true, isCancel: true, onActivate: closeError }];
    return error.paths ? (
      <FileListModal {...error} paths={error.paths} root={root} error={null} waitsForQuiet buttons={buttons} />
    ) : (
      <Modal key="error" {...error} waitsForQuiet buttons={buttons} />
    );
  }
  if (isDeletingBranch) return <DeleteBranchModal onDelete={() => void confirmDeletion()} onClose={abortDeletion} />;
  if (isPushAsked) return <PushBranchModal onPush={() => void confirmPush()} onClose={abortPush} />;
  if (isRevertAsked) return <RevertModal root={root} onRevert={() => void confirmRevert()} onClose={closeRevert} />;
  if (isCommitAsked) return <CommitModal onCommit={() => void confirmCommit()} onClose={closeCommit} />;
  if (isConflict) return <ConflictModal root={root} />;
  // The last ones, so they come back with their text after another modal.
  if (isRenaming) return <RenameModal onRename={submitRename} />;
  if (isCreating) return <NewItemModal onCreate={submitNewItem} />;
  if (deleted.length === 0) return described === null ? null : <InfoModal key={described} target={described} />;
  const changedTabs = changedTabsIn({ tabs }, deleted).map((tab) => tab.name);
  return <DeleteModal changedTabs={changedTabs} onDelete={() => void submitDelete()} />;
}
