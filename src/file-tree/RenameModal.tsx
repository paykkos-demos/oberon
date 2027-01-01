import path from "node:path";
import { Modal } from "../shared/Modal";
import { TextField } from "../shared/TextField";
import { palette } from "../shared/theme";
import { nameProblem } from "./item-name";
import { RENAME_FIELD_ID, useRenameStore } from "./rename-store";
import { useTreeStore } from "./tree-store";

const LABEL_WIDTH = 8;

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <box flexDirection="row" flexShrink={0}>
      <text fg={palette.textDim} width={LABEL_WIDTH} flexShrink={0} selectable={false}>
        {label}
      </text>
      <text fg={palette.text} wrapMode="char" flexGrow={1} flexShrink={1} flexBasis={0} selectable={false}>
        {text}
      </text>
    </box>
  );
}

/** Asks for the new name of a file or folder. */
export function RenameModal({ onRename }: { onRename: () => void }) {
  const { target, name, restored, error, setName, stepHistory, clearRestored, close } = useRenameStore();
  const root = useTreeStore((state) => state.root);
  if (!target) return null;

  const oldName = path.basename(target.path);
  const problem = nameProblem(name);
  // As in VS Code, typing replaces the name of a file but not its extension.
  const selected = target.isDirectory ? name : path.parse(name).name;

  return (
    <Modal
      label={target.isDirectory ? "rename folder" : "rename file"}
      fieldId={RENAME_FIELD_ID}
      buttons={[
        { label: "Rename", disabled: problem !== null || name === oldName, onActivate: onRename },
        { label: "Abort", onActivate: close },
      ]}
    >
      <box flexDirection="column" flexShrink={1} minHeight={0} overflow="hidden">
        <Detail label={target.isDirectory ? "Folder" : "File"} text={oldName} />
        <Detail label="Path" text={`.${path.sep}${path.relative(root, target.path)}`} />
      </box>
      <box flexDirection="column" flexShrink={0}>
        <TextField
          id={RENAME_FIELD_ID}
          name={RENAME_FIELD_ID}
          label="New name"
          value={name}
          focused
          restored={restored}
          onEdit={setName}
          onHistoryStep={stepHistory}
          onRestored={clearRestored}
          initialSelection={selected.length}
        />
        <text fg={palette.gitDeleted} wrapMode="word" minHeight={1} selectable={false}>
          {error ?? problem ?? ""}
        </text>
      </box>
    </Modal>
  );
}
