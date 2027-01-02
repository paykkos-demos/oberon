import type { ChangeGroupId } from "./change-groups-store";
import { reasonText } from "./git-status";
import type { FileChange } from "./parse-status";
import { runGitAlone } from "./run-git";

/** What the buttons of a file or a group do: put it into Staged, take it out again, or undo its changes. */
export type ChangeAction = "add" | "unstage" | "revert";

/**
 * The changes among `changes` that an action is possible for. Files of a merge conflict have no older version to go back to, and a path with a
 * slash at its end is another repository, which is not ours to delete. To add a file with a conflict means that it is solved, so the button of the
 * whole group leaves those out.
 */
export function targetsOf(action: ChangeAction, group: ChangeGroupId, changes: readonly FileChange[], isWholeGroup = false): readonly FileChange[] {
  if (group === "staged") return action === "unstage" ? changes : [];
  if (action === "add") return isWholeGroup ? changes.filter(({ kind }) => kind !== "conflict") : changes;
  if (action === "unstage") return [];
  return changes.filter(({ kind, path }) => (kind === "modified" || kind === "deleted" || kind === "untracked") && !path.endsWith("/"));
}

/** Runs a git command on files, however many they are. git names files from the top of the repository. Returns why it failed, or null. */
async function runOnFiles(root: string, command: readonly string[], files: readonly string[]): Promise<string | null> {
  if (files.length === 0) return null;
  // Without `literal`, a file such as `[id].ts` would stand for other files too.
  const input = files.map((file) => `:(top,literal)${file}\0`).join("");
  const args = [...command, "--pathspec-from-file=-", "--pathspec-file-nul"];
  const { code, errors, problem } = await runGitAlone(args, root, undefined, input);
  return code === 0 ? null : reasonText(problem?.message ?? errors);
}

const pathsOf = (changes: readonly FileChange[]) => changes.map(({ path }) => path);

export const stageChanges = (root: string, changes: readonly FileChange[]) => runOnFiles(root, ["add"], pathsOf(changes));

/** Not `git restore --staged`, which fails before the first commit. The old path of a renamed file is staged as deleted. */
export const unstageChanges = (root: string, changes: readonly FileChange[]) =>
  runOnFiles(root, ["reset", "--quiet"], changes.flatMap(({ path, kind, from }) => (kind === "renamed" && from !== undefined ? [path, from] : [path])));

/** Brings back the staged version of files that git knows, or else the one of the last commit. What was different is lost. */
export const restoreFiles = (root: string, changes: readonly FileChange[]) => runOnFiles(root, ["restore", "--worktree"], pathsOf(changes));
