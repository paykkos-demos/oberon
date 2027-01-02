import { useState } from "react";
import { Checkbox } from "../shared/Checkbox";
import { FoldRow } from "../shared/FoldRow";
import { Modal } from "../shared/Modal";
import { palette } from "../shared/theme";
import { useCommitStore } from "./commit-store";
import { commitSummary, PUSHED_WARNING } from "./commit-text";
import { MessageField } from "./MessageField";

const MAX_WIDTH = 76;

interface CommitModalProps {
  onCommit: () => void;
  onClose: () => void;
}

/** Asks for the message of a commit, and whether it replaces the last one. */
export function CommitModal({ onCommit, onClose }: CommitModalProps) {
  const { info, text, isAmend, isCommitting, error, setAmend } = useCommitStore();
  const [isOpen, setOpen] = useState(true);
  const summary = commitSummary(info, isAmend);
  const firstLine = text.trim().split("\n")[0];

  return (
    <Modal
      label="commit"
      maxWidth={MAX_WIDTH}
      buttons={[
        {
          label: isCommitting ? "Committing…" : isAmend ? "Amend" : "Commit",
          isDefault: true,
          disabled: isCommitting || !summary.isPossible || firstLine === "",
          onActivate: onCommit,
        },
        // A hook can take long, so this also stops a commit.
        { label: "Abort", isCancel: true, onActivate: onClose },
      ]}
    >
      <text fg={summary.color} wrapMode="word" flexShrink={0} selectable={false}>
        {summary.text}
      </text>
      <box flexDirection="column" flexShrink={1} minHeight={0}>
        <FoldRow
          name="message"
          title={isOpen ? "Message" : `Message: ${firstLine || "empty"}`}
          open={isOpen}
          color={palette.textDim}
          onToggle={() => setOpen(!isOpen)}
        />
        {isOpen && <MessageField />}
      </box>
      {/* git cannot amend during a merge. */}
      {info?.last && info.mergeMessage === null && <Checkbox label="Amend the last commit" checked={isAmend} onChange={setAmend} />}
      {isAmend && info?.last?.isPushed && (
        <text fg={palette.gitModified} wrapMode="word" flexShrink={0} selectable={false}>
          {PUSHED_WARNING}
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
