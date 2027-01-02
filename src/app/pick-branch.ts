import { useConversationStore } from "../agent/conversation-store";
import { unsavedPaths } from "../editor/save-tabs";
import { useTreeStore } from "../file-tree/tree-store";
import { useErrorStore } from "../shared/error-store";
import { CLOSED_PICKER, useBranchPickerStore } from "../version-control/branch-picker-store";
import { fetchBranches } from "../version-control/fetch-branches";
import { followFolder } from "../version-control/follow-folder";
import { readBranches, type Branch } from "../version-control/read-branches";
import { switchBranch } from "../version-control/switch-branch";
import { switchProblem, type SwitchProblem } from "../version-control/switch-problem";
import { followBranch } from "./follow-branch";

/** Ends what the open picker still waits for, except for a switch. */
let session = new AbortController();

/** Aborted once the picker that is open now closes. */
export const pickerSignal = () => session.signal;

const picker = useBranchPickerStore;
const openRoot = () => useTreeStore.getState().root;

/** What is in the way of a switch, in Oberon or in git. */
const findProblem = async (branch: Branch | null, branches: readonly Branch[]) => ownProblem() ?? (await switchProblem(openRoot(), branch, branches));

let checks = 0;

/** Finds out whether the selected branch can be switched to, for the button and the reason above it. */
async function check(signal: AbortSignal): Promise<void> {
  const { branches, selected, work } = picker.getState();
  // A switch changes what is checked, and checks by itself.
  if (branches === null || work === "switching") return;
  const id = ++checks;
  const problem = await findProblem(branches.find(({ ref }) => ref === selected) ?? null, branches);
  // Only the last check counts, because the selection can have changed meanwhile.
  if (signal.aborted || id !== checks || picker.getState().work === "switching") return;
  picker.setState((last) => (last.checked === selected && Bun.deepEquals(last.problem, problem) ? last : { problem, checked: selected }));
}

/** Long enough that a held arrow key does not start git for every branch on the way. */
const CHECK_DELAY_MS = 80;

export function selectBranch(ref: string): void {
  const { signal } = session;
  picker.setState({ selected: ref });
  setTimeout(() => {
    if (!signal.aborted && picker.getState().selected === ref) void check(signal);
  }, CHECK_DELAY_MS);
}

/** Reads the branches into the open picker. A selected branch that is gone is no longer selected. */
async function readIntoPicker(signal: AbortSignal): Promise<readonly Branch[]> {
  const result = await readBranches(openRoot(), signal);
  if (signal.aborted) return [];
  if ("error" in result) {
    picker.setState({ branches: [], error: result.error, selected: null });
    return [];
  }
  const { branches, remotes } = result;
  picker.setState(({ selected }) => ({
    branches,
    remotes,
    error: null,
    selected: branches.some(({ ref }) => ref === selected) ? selected : null,
  }));
  return branches;
}

/** Reads and checks the open picker once more, after something has changed the branches. */
export async function readAgain(): Promise<void> {
  const { signal } = session;
  await readIntoPicker(signal);
  await check(signal);
}

export function openBranchPicker(): void {
  session.abort();
  session = new AbortController();
  picker.setState({ ...CLOSED_PICKER, isOpen: true });
  const { signal } = session;
  void readIntoPicker(signal).then(() => {
    if (signal.aborted) return;
    // Also after changes of other programs, so that the button works as soon as nothing is in the way any more.
    signal.addEventListener("abort", followFolder(openRoot(), () => check(signal)), { once: true });
  });
}

export function closeBranchPicker(): void {
  if (picker.getState().work === "switching") return;
  session.abort();
  picker.setState(CLOSED_PICKER);
}

export async function fetchIntoPicker(): Promise<void> {
  if (picker.getState().work !== null) return;
  const { signal } = session;
  picker.setState({ work: "fetching", done: null });
  const problem = await fetchBranches(openRoot(), signal);
  if (signal.aborted) return;
  await readIntoPicker(signal);
  if (signal.aborted) return;
  picker.setState({ work: null, done: problem === null ? "Fetched" : null });
  if (problem !== null) useErrorStore.getState().showError({ label: "fetch failed", text: problem });
}

/** What stands in the way inside of Oberon, which git cannot know. */
export function ownProblem(): SwitchProblem | null {
  if (useConversationStore.getState().isRunning) {
    return { text: "The agent is still working, and may be changing files. Wait until it is done, or stop it first." };
  }
  const paths = unsavedPaths();
  if (paths.length === 0) return null;
  return { text: `${paths.length === 1 ? "This file has" : `${paths.length} files have`} changes that are not saved. Save or undo them first.`, paths };
}

async function trySwitch(ref: string): Promise<SwitchProblem | null> {
  const root = openRoot();
  // Read again, because another program can have changed the branches since.
  const branches = await readIntoPicker(session.signal);
  const branch = branches.find((each) => each.ref === ref);
  if (!branch) return { text: picker.getState().error ?? "This branch no longer exists." };
  const problem = await findProblem(branch, branches);
  if (problem) return problem;

  const result = await switchBranch(root, branch);
  // Also after a failure, which can have changed some files.
  followBranch();
  if (!result.isSwitched) {
    await readIntoPicker(session.signal);
    return result.problem;
  }
  picker.setState({ work: null });
  closeBranchPicker();
  if (result.problem) {
    const text = `${branch.localName} is the current branch now, but git reported a problem:\n\n${result.problem.text}`;
    useErrorStore.getState().showError({ label: "branch switched", text });
  }
  return null;
}

/**
 * Switches to the selected branch. Everything is checked again, because it can have changed since the last check. If the switch fails,
 * a modal above the picker says why.
 */
export async function switchToSelected(): Promise<void> {
  const { selected, checked, problem: known, work } = picker.getState();
  if (selected === null || checked !== selected || known !== null || work !== null) return;
  picker.setState({ work: "switching" });
  const problem = await trySwitch(selected);
  picker.setState({ work: null });
  void check(session.signal);
  if (problem) useErrorStore.getState().showError({ label: "cannot switch", ...problem });
}
