import { Modal } from "../shared/Modal";
import { palette } from "../shared/theme";
import { useBranchPickerStore } from "./branch-picker-store";
import { pushText } from "./branch-text";

interface PushBranchModalProps {
  onPush: () => void;
  onClose: () => void;
}

/** Asks before a branch is pushed, because others can see it then. */
export function PushBranchModal({ onPush, onClose }: PushBranchModalProps) {
  const { push, work } = useBranchPickerStore();
  if (!push) return null;
  const isPushing = work === "pushing";

  return (
    <Modal
      label="push branch"
      buttons={[
        { label: isPushing ? "Pushing…" : "Push", disabled: isPushing, onActivate: onPush },
        // Also during the push, because a remote can take long to answer.
        { label: "Abort", isDefault: true, isCancel: true, onActivate: onClose },
      ]}
    >
      <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
        {pushText(push.branch, push.target)}
      </text>
    </Modal>
  );
}
