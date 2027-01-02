import { useTreeStore } from "../file-tree/tree-store";
import { useErrorStore } from "../shared/error-store";
import { useBranchPickerStore } from "../version-control/branch-picker-store";
import { countOwnCommits, deleteBranch } from "../version-control/delete-branch";
import type { Branch } from "../version-control/read-branches";
import { readAgain } from "./pick-branch";

const picker = useBranchPickerStore;
const openRoot = () => useTreeStore.getState().root;

/** Ends a push that is still running. */
let deleting = new AbortController();

/** Opens the question above the picker. It can be answered once the commits are counted. */
export async function askToDelete(branch: Branch): Promise<void> {
  if (picker.getState().work !== null) return;
  picker.setState({ deletion: { branch, ownCommits: "counting" } });
  const ownCommits = await countOwnCommits(openRoot(), branch);
  if (picker.getState().deletion?.branch === branch) picker.setState({ deletion: { branch, ownCommits } });
}

/** Closes the question, and stops waiting for the remote. */
export function abortDeletion(): void {
  deleting.abort();
  picker.setState({ deletion: null });
}

export async function confirmDeletion(): Promise<void> {
  const { deletion, work } = picker.getState();
  if (!deletion || work !== null) return;
  deleting = new AbortController();
  const { signal } = deleting;
  picker.setState({ work: "deleting" });
  const problem = await deleteBranch(openRoot(), deletion.branch, signal);
  // Also after a failure, because the branch can be gone already.
  await readAgain();
  picker.setState({ work: null, deletion: null });
  if (problem !== null && !signal.aborted) useErrorStore.getState().showError({ label: "not deleted", text: problem });
}
