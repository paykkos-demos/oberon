import { useConflictStore } from "../editor/conflict-store";
import { useEditorStore } from "../editor/editor-store";
import { failureText, saveTabs, unsavedPaths } from "../editor/save-tabs";
import { useErrorStore } from "../shared/error-store";

/** Saves the files. For the rest, modals say why they failed, and ask before replacing what something else has changed. */
function save(paths: readonly string[], overwrite = false): void {
  const report = saveTabs(paths, overwrite);
  if (report.failures.length > 0) useErrorStore.getState().showError({ label: "not saved", text: failureText(report) });
  if (report.conflicts.length > 0) useConflictStore.getState().ask(report.conflicts);
}

export function saveActiveTab(): void {
  const { activePath } = useEditorStore.getState();
  if (activePath !== null) save([activePath]);
}

export const saveAllTabs = () => save(unsavedPaths());

/** Saves the files of the open modal over the changes of something else. */
export function overwriteConflicts(): void {
  const { paths, close } = useConflictStore.getState();
  close();
  save(paths, true);
}
