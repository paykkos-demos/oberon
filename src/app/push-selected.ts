import { useTreeStore } from "../file-tree/tree-store";
import { useErrorStore } from "../shared/error-store";
import { useBranchPickerStore } from "../version-control/branch-picker-store";
import { pushBranch, pushTarget } from "../version-control/push-branch";
import type { Branch } from "../version-control/read-branches";
import { readAgain } from "./pick-branch";

const picker = useBranchPickerStore;

let pushing = new AbortController();

/** Opens the question above the picker. */
export function askToPush(branch: Branch): void {
  const { work, branches, remotes } = picker.getState();
  const target = pushTarget(branch, branches ?? [], remotes);
  if (work === null && target) picker.setState({ push: { branch, target } });
}

/** Closes the question, and stops waiting for the remote. */
export function abortPush(): void {
  pushing.abort();
  picker.setState({ push: null });
}

export async function confirmPush(): Promise<void> {
  const { push, work } = picker.getState();
  if (!push || work !== null) return;
  pushing = new AbortController();
  const { signal } = pushing;
  picker.setState({ work: "pushing", done: null });
  const problem = await pushBranch(useTreeStore.getState().root, push.branch, push.target, signal);
  // Also after a failure, because the remote can have taken it already.
  await readAgain();
  picker.setState({ work: null, push: null, done: problem === null ? "Pushed" : null });
  if (problem !== null && !signal.aborted) useErrorStore.getState().showError({ label: "push failed", text: problem });
}
