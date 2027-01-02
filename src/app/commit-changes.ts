import { reloadTabs } from "../editor/reload-tabs";
import { useTreeStore } from "../file-tree/tree-store";
import { NO_HISTORY } from "../shared/undo-history";
import { commitStaged, readCommitInfo } from "../version-control/commit";
import { givenText, NO_COMMIT, useCommitStore } from "../version-control/commit-store";
import { commitSummary } from "../version-control/commit-text";
import { changeActionsDone } from "./change-files";

const store = useCommitStore;

/** Ends what the open window still waits for. */
let session = new AbortController();
/** The folder that the kept message belongs to. */
let messageRoot = "";

export async function openCommit(): Promise<void> {
  session.abort();
  session = new AbortController();
  const { signal } = session;
  const { root } = useTreeStore.getState();
  store.setState({ ...NO_COMMIT, isOpen: true, ...(messageRoot !== root && { text: "", history: NO_HISTORY }) });
  messageRoot = root;
  // A file that was just added counts too.
  await changeActionsDone();
  const info = await readCommitInfo(root);
  if (signal.aborted) return;
  if ("error" in info) {
    store.setState({ error: info.error });
    return;
  }
  const { mergeMessage } = info;
  store.setState(({ text }) => ({ info, ...(mergeMessage !== null && text.trim() === "" && givenText(mergeMessage)) }));
}

/** Also stops a commit that is still running. */
export function closeCommit(): void {
  session.abort();
  store.getState().close();
}

export async function confirmCommit(): Promise<void> {
  const { info, text, isAmend, isCommitting } = store.getState();
  if (isCommitting || text.trim() === "" || !commitSummary(info, isAmend).isPossible) return;
  const { signal } = session;
  store.setState({ isCommitting: true, error: null });
  const error = await commitStaged(useTreeStore.getState().root, text, isAmend, signal);
  // A hook can have changed files, such as one that formats them.
  reloadTabs();
  if (signal.aborted) return;
  store.setState(error === null ? { ...NO_COMMIT, text: "", history: NO_HISTORY } : { isCommitting: false, error });
}
