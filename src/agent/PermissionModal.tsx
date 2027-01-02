import { useState } from "react";
import { Checkbox } from "../shared/Checkbox";
import { Modal } from "../shared/Modal";
import { useConversationStore } from "./conversation-store";
import type { PermissionItem } from "./output-items";
import { permissionText } from "./permission-text";

/** Asks whether the agent may do something. The checkbox only counts together with Allow. */
export function PermissionModal({ permission }: { permission: PermissionItem }) {
  const { decide, allowAll } = useConversationStore.getState();
  const [isForAll, setForAll] = useState(false);

  return (
    <Modal
      label="permission"
      waitsForQuiet
      text={permissionText(permission)}
      buttons={[
        { label: "Allow", onActivate: () => (isForAll ? allowAll() : decide(permission.id, "once")) },
        { label: "Deny", isDefault: true, isCancel: true, onActivate: () => decide(permission.id, "reject") },
      ]}
    >
      <Checkbox label="Allow everything for this session" checked={isForAll} onChange={setForAll} />
    </Modal>
  );
}
