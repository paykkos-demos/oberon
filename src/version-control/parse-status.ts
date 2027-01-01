import path from "node:path";

export type ChangeKind = "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "conflict";

export interface FileChange {
  /** Relative to the top folder of the repository. */
  path: string;
  name: string;
  /** The folder of the file, or an empty text at the top. */
  folder: string;
  kind: ChangeKind;
  /** The old path of a renamed or copied file. */
  from?: string;
}

export interface GitStatus {
  /** The current branch, the short commit id if no branch is checked out, or null outside a repository. */
  branch: string | null;
  staged: FileChange[];
  /** Everything that is not staged, with new files and conflicts. A file can be in both lists. */
  unstaged: FileChange[];
  /** The number of files in the two lists, where a file in both counts once. */
  fileCount: number;
}

const SHORT_ID_LENGTH = 7;

const KINDS: Partial<Record<string, ChangeKind>> = {
  M: "modified",
  T: "modified",
  A: "added",
  D: "deleted",
  R: "renamed",
  C: "copied",
};

/** The number of fields before the path, for each kind of record. */
const FIELDS_BEFORE_PATH: Partial<Record<string, number>> = { "1": 8, "2": 9, u: 10, "?": 1 };

function fileChange(file: string, kind: ChangeKind): FileChange {
  const folder = path.posix.dirname(file);
  return { path: file, name: path.posix.basename(file), folder: folder === "." ? "" : folder, kind };
}

const isMove = (kind: ChangeKind) => kind === "renamed" || kind === "copied";

const byPath = (a: FileChange, b: FileChange) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/**
 * Reads the output of `git status --porcelain=v2 --branch -z`. Its records end with a zero byte. A
 * renamed file has a second record with its old path.
 */
export function parseStatus(output: string): GitStatus {
  const status: GitStatus = { branch: null, staged: [], unstaged: [], fileCount: 0 };
  let commit = "";
  const records = output.split("\0");

  for (let i = 0; i < records.length; i++) {
    const fields = records[i].split(" ");
    const [type, xy] = fields;
    if (type === "#") {
      if (xy === "branch.oid") commit = fields[2].slice(0, SHORT_ID_LENGTH);
      if (xy === "branch.head") status.branch = fields[2] === "(detached)" ? commit : fields[2];
      continue;
    }
    const pathField = FIELDS_BEFORE_PATH[type];
    if (pathField === undefined) continue;
    const file = fields.slice(pathField).join(" ");
    status.fileCount++;
    const from = type === "2" ? records[++i] : undefined;
    const change = (kind: ChangeKind) => ({ ...fileChange(file, kind), ...(from !== undefined && isMove(kind) && { from }) });
    if (type === "?") status.unstaged.push(fileChange(file, "untracked"));
    else if (type === "u") status.unstaged.push(fileChange(file, "conflict"));
    else {
      const [staged, unstaged] = [KINDS[xy[0]], KINDS[xy[1]]];
      if (staged) status.staged.push(change(staged));
      if (unstaged) status.unstaged.push(change(unstaged));
    }
  }

  status.staged.sort(byPath);
  status.unstaged.sort(byPath);
  return status;
}
