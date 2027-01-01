import { useEffect } from "react";
import { useConversationStore } from "../agent/conversation-store";
import { useModelMenuStore } from "../agent/model-menu-store";
import { openPermission } from "../agent/open-requests";
import { permissionText } from "../agent/permission-text";
import { useRenameStore } from "../file-tree/rename-store";
import { RenameModal } from "../file-tree/RenameModal";
import { useContextMenuStore } from "../menus/context-menu-store";
import { useMenuBarStore } from "../menus/menu-bar-store";
import { useErrorStore } from "../shared/error-store";
import { Modal } from "../shared/Modal";
import { submitRename } from "./submit-rename";

/** Changes are not supported yet, so they can only be denied. */
const CAN_ALLOW = false;

/** The modal of the app, if one is needed. There is never more than one. */
export function Modals() {
  const { items, isResetAsked, decide, reset, askReset } = useConversationStore();
  const permission = openPermission(items);
  const { error, closeError } = useErrorStore();
  const isRenaming = useRenameStore((state) => state.target !== null);
  const shown = isResetAsked ? "reset" : permission ? "permission" : error ? "error" : isRenaming ? "rename" : null;

  // A modal can come up at any time, also while a menu is open.
  useEffect(() => {
    if (shown === null) return;
    useMenuBarStore.getState().closeMenu();
    useContextMenuStore.getState().closeMenu();
    useModelMenuStore.getState().closeMenu();
  }, [shown]);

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
  // The last one, so it comes back with its text after another modal.
  return isRenaming ? <RenameModal onRename={submitRename} /> : null;
}
