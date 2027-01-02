import { useTreeStore } from "../file-tree/tree-store";
import { useErrorStore } from "../shared/error-store";
import { useBranchPickerStore } from "../version-control/branch-picker-store";
import { canPull, pullBranch } from "../version-control/pull-branch";
import { followBranch } from "./follow-branch";
import { ownProblem, pickerSignal, readAgain } from "./pick-branch";

const picker = useBranchPickerStore;

/** Pulls the current branch. The picker stays open. */
export async function pullCurrent(): Promise<void> {
  const { branches, work } = picker.getState();
  const branch = branches?.find(canPull);
  if (!branches || !branch || work !== null) return;
  const { showError } = useErrorStore.getState();
  const blocked = ownProblem();
  if (blocked) {
    showError({ label: "cannot pull", ...blocked });
    return;
  }
  const signal = pickerSignal();
  picker.setState({ work: "pulling", done: null });
  const result = await pullBranch(useTreeStore.getState().root, branch, branches, signal);
  if (result === null) return;
  // Also after a failure, which can have changed some files, and if the picker was closed meanwhile.
  followBranch();
  if (!signal.aborted) {
    await readAgain();
    const done = "problem" in result ? null : result.hasNews ? "Pulled" : "Nothing new to pull";
    if (!signal.aborted) picker.setState({ work: null, done });
  }
  if ("problem" in result) showError({ label: "pull failed", text: result.problem });
}
