import { useEffect } from "react";
import { useConversationStore } from "../agent/conversation-store";
import { useModelMenuStore } from "../agent/model-menu-store";
import { openPermission } from "../agent/open-requests";
import { permissionText } from "../agent/permission-text";
import { changedTabsIn } from "../editor/close-tabs";
import { useConflictStore } from "../editor/conflict-store";
import { useEditorStore } from "../editor/editor-store";
import { useUnsavedStore } from "../editor/unsaved-store";
import { useDeleteStore } from "../file-tree/delete-store";
import { DeleteModal } from "../file-tree/DeleteModal";
import { NewItemModal } from "../file-tree/NewItemModal";
import { useNewItemStore } from "../file-tree/new-item-store";
import { useTreeStore } from "../file-tree/tree-store";
import { useRenameStore } from "../file-tree/rename-store";
import { RenameModal } from "../file-tree/RenameModal";
import { useContextMenuStore } from "../menus/context-menu-store";
import { useMenuBarStore } from "../menus/menu-bar-store";
import { useErrorStore } from "../shared/error-store";
import { Modal } from "../shared/Modal";
import { ConflictModal } from "./ConflictModal";
import { submitDelete } from "./submit-delete";
import { submitNewItem } from "./submit-new-item";
import { submitRename } from "./submit-rename";
import { UnsavedModal } from "./UnsavedModal";

/** Changes are not supported yet, so they can only be denied. */
const CAN_ALLOW = false;

/** The modal of the app, if one is needed. There is never more than one. */
export function Modals() {
  const { items, isResetAsked, decide, reset, askReset } = useConversationStore();
  const permission = openPermission(items);
  const { error, closeError } = useErrorStore();
  const isRenaming = useRenameStore((state) => state.target !== null);
  const isCreating = useNewItemStore((state) => state.target !== null);
  const deleted = useDeleteStore((state) => state.targets);
  const isLeaving = useUnsavedStore((state) => state.question !== null);
  const isConflict = useConflictStore((state) => state.paths.length > 0);
  const root = useTreeStore((state) => state.root);
  const tabs = useEditorStore((state) => state.tabs);
  const fileModal = isRenaming ? "rename" : isCreating ? "new item" : deleted.length > 0 ? "delete" : null;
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
        label="reset session"
        text="Are you sure? The agent forgets the whole conversation. Files that it changed stay as they are."
        buttons={[
          { label: "Yes", onActivate: reset },
          { label: "No", onActivate: () => askReset(false) },
        ]}
      />
    );
  }
  if (permission) {
    return (
      <Modal
        key={permission.id}
        label="permission"
        text={permissionText(permission)}
        buttons={[
          { label: "Allow", disabled: !CAN_ALLOW, onActivate: () => decide(permission.id, "once") },
          { label: "Deny", onActivate: () => decide(permission.id, "reject") },
        ]}
      />
    );
  }
  if (error) return <Modal {...error} buttons={[{ label: "OK", onActivate: closeError }]} />;
  if (isConflict) return <ConflictModal root={root} />;
  // The last ones, so they come back with their text after another modal.
  if (isRenaming) return <RenameModal onRename={submitRename} />;
  if (isCreating) return <NewItemModal onCreate={submitNewItem} />;
  if (deleted.length === 0) return null;
  const changedTabs = changedTabsIn({ tabs }, deleted).map((tab) => tab.name);
  return <DeleteModal changedTabs={changedTabs} onDelete={() => void submitDelete()} />;
}
