import path from "node:path";
import { NO_HISTORY } from "../shared/undo-history";
import { nameProblem } from "./item-name";
import { NameModal, pathInRoot } from "./NameModal";
import { NEW_ITEM_FIELD_ID, useNewItemStore } from "./new-item-store";
import { useTreeStore } from "./tree-store";

/** Asks for the name of a new file or folder. */
export function NewItemModal({ onCreate }: { onCreate: () => void }) {
  const state = useNewItemStore();
  const root = useTreeStore((tree) => tree.root);
  const { target, name, history } = state;
  if (!target) return null;

  const problem = nameProblem(name);

  return (
    <NameModal
      label={target.isDirectory ? "new folder" : "new file"}
      details={[
        ["Inside", path.basename(target.folder) || target.folder],
        ["Path", pathInRoot(root, target.folder)],
      ]}
      fieldId={NEW_ITEM_FIELD_ID}
      fieldLabel={target.isDirectory ? "Folder name" : "File name"}
      state={state}
      // The field starts empty, which is no mistake of the user.
      problem={history === NO_HISTORY ? null : problem}
      confirm={{ label: "Create", disabled: problem !== null, onActivate: onCreate }}
    />
  );
}
