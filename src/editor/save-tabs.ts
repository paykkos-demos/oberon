import { useEditorStore } from "./editor-store";
import { isUnsaved } from "./editor-tab";
import { saveToDisk } from "./save-to-disk";

/** What could not be saved. */
export interface SaveReport {
  /** The paths of files that something else has changed. */
  conflicts: string[];
  failures: { name: string; reason: string }[];
}

/** The paths of all tabs with unsaved changes, or of those among `paths`. */
export const unsavedPaths = (paths?: readonly string[]) =>
  useEditorStore
    .getState()
    .tabs.filter((tab) => isUnsaved(tab) && (paths?.includes(tab.path) ?? true))
    .map((tab) => tab.path);

/** Saves the tabs with unsaved changes among `paths`. The others, and those that fail, stay as they are. */
export function saveTabs(paths: readonly string[], overwrite = false): SaveReport {
  const report: SaveReport = { conflicts: [], failures: [] };
  const { tabs, setSaved } = useEditorStore.getState();
  for (const tab of tabs) {
    if (!paths.includes(tab.path) || !isUnsaved(tab)) continue;
    const { path, name, content, disk = null, saveProblem } = tab;
    const result = saveProblem === undefined ? saveToDisk(path, content, disk, overwrite) : { failure: saveProblem };
    if (result === "conflict") report.conflicts.push(path);
    else if ("failure" in result) report.failures.push({ name, reason: result.failure });
    else setSaved(path, result.disk);
  }
  return report;
}

const MAX_REASONS = 3;

/** One paragraph for each file that failed, but not more than fit into a modal. */
export function failureText({ failures }: Pick<SaveReport, "failures">): string {
  const reasons = failures.slice(0, MAX_REASONS).map(({ name, reason }) => `${name}: ${reason}`);
  const more = failures.length - reasons.length;
  return [...reasons, ...(more > 0 ? [`And ${more} more.`] : [])].join("\n\n");
}
