import { isPixelFile } from "../pictures/picture-files";
import type { ChangeGroupId } from "../version-control/change-groups-store";
import { pathOfChange } from "../version-control/change-of-file";
import type { FileChange } from "../version-control/parse-status";
import { runGit } from "../version-control/run-git";
import { parseDiff, type FileDiff } from "./file-diff";

/** Longer ones would block the app while they are colored. */
const MAX_LENGTH = 20 * 1024 * 1024;

const OPTIONS = [
  "diff",
  // The settings of the user could change the format.
  "--no-ext-diff",
  "--no-textconv",
  "--no-color",
  "--no-relative",
  "--submodule=short",
  // The whole file, not only the lines around the changes.
  "--unified=100000000",
];

/** git gives all paths from the top of the repository. Without `literal`, signs such as `*` would be a pattern. */
const fromTop = (file: string) => `:(top,literal)${file}`;

function argumentsFor(root: string, { path, kind, from }: FileChange, group: ChangeGroupId): string[] {
  if (kind === "untracked") return [...OPTIONS, "--no-index", "--", "/dev/null", pathOfChange(root, path)];
  // As git status already knows that the two belong together, any similarity is enough.
  const pairs = kind === "renamed" ? ["--find-renames=1%"] : kind === "copied" ? ["--find-copies=1%", "--find-copies-harder"] : [];
  const side = group === "staged" ? ["--cached"] : kind === "conflict" ? ["HEAD"] : [];
  return [...OPTIONS, ...pairs, ...side, "--", ...(from === undefined ? [] : [fromTop(from)]), fromTop(path)];
}

const onlyNote = (note: string): FileDiff => ({ lines: [], note });

/** Reads what has changed in a file, between the last commit and the staging area, or from there to the disk. */
export async function readDiff(root: string, change: FileChange, group: ChangeGroupId, signal?: AbortSignal): Promise<FileDiff> {
  if (change.path.endsWith("/")) return onlyNote("This folder is a git repository of its own.");
  const { code, output, errors, problem, isCut } = await runGit(argumentsFor(root, change, group), root, signal, MAX_LENGTH);
  if (isCut) return onlyNote("This file is too large to show its changes.");
  // With `--no-index`, 1 only means that there are differences.
  const isDone = code === 0 || (code === 1 && change.kind === "untracked" && output !== "");
  if (!isDone) return onlyNote(`git error: ${(problem?.message ?? errors.trim().split("\n")[0]) || "It gave no reason."}`);
  const diff = parseDiff(output);
  if (diff.lines.length === 0 && isPixelFile(change.path)) diff.note = "Pictures have no text to compare.";
  return change.from === undefined ? diff : { ...diff, from: change.from };
}
