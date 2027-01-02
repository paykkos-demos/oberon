import fs from "node:fs";
import { closeTabsIn } from "./close-tabs";
import { useEditorStore } from "./editor-store";
import { fileOfTab, isUnsaved, readTab, type EditorTab } from "./editor-tab";

const isFile = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

/** The tab with the text on the disk, without the undo history of the old text. Its new id makes the editor load it. */
function reloaded(tab: EditorTab): EditorTab {
  if (tab.changes || isUnsaved(tab)) return tab;
  const read = readTab(tab.path);
  const isSame = tab.disk !== undefined && tab.saveProblem === read.saveProblem && Bun.deepEquals(tab.disk, read.disk);
  return isSame ? tab : { ...read, picture: tab.picture };
}

/** Reads the files of all tabs again after many changes at once, and closes the tabs of files that are gone. Unsaved ones stay. */
export function reloadTabs(): void {
  const gone = useEditorStore.getState().tabs.filter((tab) => !isFile(fileOfTab(tab)));
  closeTabsIn(gone.map((tab) => tab.path));
  useEditorStore.setState((state) => {
    const tabs = state.tabs.map(reloaded);
    const changed = new Set(tabs.filter((tab, i) => tab !== state.tabs[i]).map((tab) => tab.path));
    if (changed.size === 0) return state;
    // The folded blocks belong to the old text.
    const folds = Object.fromEntries(Object.entries(state.folds).filter(([file]) => !changed.has(file)));
    return { tabs, folds, restored: null, reveal: null };
  });
}
