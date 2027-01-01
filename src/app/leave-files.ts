import { useEditorStore } from "../editor/editor-store";
import { failureText, saveTabs, unsavedPaths } from "../editor/save-tabs";
import { useUnsavedStore, type LeaveReason } from "../editor/unsaved-store";

/** Does something that discards the text of tabs, but asks first if some of it is not saved. Without `paths`, all tabs count. */
export function leaveFiles(reason: LeaveReason, proceed: () => void, paths?: readonly string[]): void {
  const unsaved = unsavedPaths(paths);
  const { question, ask } = useUnsavedStore.getState();
  if (unsaved.length === 0) proceed();
  // A second try to quit must neither close the question nor answer it.
  else if (question?.reason !== "exit") ask(reason, unsaved, proceed);
}

export const requestExit = (exit: () => void) => leaveFiles("exit", exit);

export const closeTab = (file: string) => leaveFiles("close tab", () => useEditorStore.getState().close(file), [file]);

/** Goes on without saving. */
export function discardAndLeave(): void {
  const { question, close } = useUnsavedStore.getState();
  close();
  question?.proceed();
}

/** Saves the files of the open modal and goes on. If some are left, the modal stays open and says why. */
export function saveAndLeave(): void {
  const { question, fail } = useUnsavedStore.getState();
  if (!question) return;
  const report = saveTabs(question.paths);
  if (report.failures.length === 0 && report.conflicts.length === 0) return discardAndLeave();
  const changed = "Another program has changed this file. Save it from the File menu to decide which version stays.";
  const conflicts = useEditorStore
    .getState()
    .tabs.filter((tab) => report.conflicts.includes(tab.path))
    .map(({ name }) => ({ name, reason: changed }));
  fail(failureText({ failures: [...report.failures, ...conflicts] }));
}
