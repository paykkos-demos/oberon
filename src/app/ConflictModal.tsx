import { useConflictStore } from "../editor/conflict-store";
import { FileListModal } from "../editor/FileListModal";
import { overwriteConflicts } from "./save-files";

/** Asks before saving over changes that something else has made. */
export function ConflictModal({ root }: { root: string }) {
  const { paths, close } = useConflictStore();
  const [these, them] = paths.length === 1 ? ["This file was", "it"] : ["These files were", "them"];
  return (
    <FileListModal
      label="changed on disk"
      text={`${these} changed by another program after you opened ${them} here. Overwrite replaces those changes with your text. Abort saves nothing.`}
      paths={paths}
      root={root}
      buttons={[
        { label: "Overwrite", onActivate: overwriteConflicts },
        { label: "Abort", isDefault: true, isCancel: true, onActivate: close },
      ]}
    />
  );
}
