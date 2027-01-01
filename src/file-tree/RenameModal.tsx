import path from "node:path";
import { nameProblem } from "./item-name";
import { NameModal, pathInRoot } from "./NameModal";
import { RENAME_FIELD_ID, useRenameStore } from "./rename-store";
import { useTreeStore } from "./tree-store";

/** Asks for the new name of a file or folder. */
export function RenameModal({ onRename }: { onRename: () => void }) {
  const state = useRenameStore();
  const root = useTreeStore((tree) => tree.root);
  const { target, name } = state;
  if (!target) return null;

  const oldName = path.basename(target.path);
  const problem = nameProblem(name);
  // As in VS Code, typing replaces the name of a file but not its extension.
  const selected = target.isDirectory ? name : path.parse(name).name;

  return (
    <NameModal
      label={target.isDirectory ? "rename folder" : "rename file"}
      details={[
        [target.isDirectory ? "Folder" : "File", oldName],
        ["Path", pathInRoot(root, target.path)],
      ]}
      fieldId={RENAME_FIELD_ID}
      fieldLabel="New name"
      state={state}
      problem={problem}
      initialSelection={selected.length}
      confirm={{ label: "Rename", disabled: problem !== null || name === oldName, onActivate: onRename }}
    />
  );
}
