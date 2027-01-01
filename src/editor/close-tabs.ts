import { isInside } from "../shared/moved-path";
import { useEditorStore, type EditorState } from "./editor-store";
import { isUnsaved, type EditorTab } from "./editor-tab";

const isIn = (tab: EditorTab, items: readonly string[]) => items.some((item) => isInside(tab.path, item));

/** The tabs of files, or of files in folders, with unsaved changes. Nothing else has that text. */
export const changedTabsIn = ({ tabs }: Pick<EditorState, "tabs">, items: readonly string[]) =>
  tabs.filter((tab) => isIn(tab, items) && isUnsaved(tab));

/** Closes the tabs of deleted files, or of files in deleted folders, except for unsaved ones. */
export function closeTabsIn(items: readonly string[]): void {
  useEditorStore.setState((state) => {
    const stays = (tab: EditorTab) => !isIn(tab, items) || isUnsaved(tab);
    const tabs = state.tabs.filter(stays);
    if (tabs.length === state.tabs.length) return state;
    const paths = new Set(tabs.map((tab) => tab.path));
    const keep = <T>(record: Record<string, T>) =>
      Object.fromEntries(Object.entries(record).filter(([file]) => paths.has(file)));
    const rest = { tabs, scrollOffsets: keep(state.scrollOffsets), carets: keep(state.carets), folds: keep(state.folds) };
    if (state.activePath !== null && paths.has(state.activePath)) return rest;
    // As when one tab is closed, the next one becomes active, or the last one.
    const before = state.tabs.slice(0, state.tabs.findIndex((tab) => tab.path === state.activePath)).filter(stays).length;
    const activePath = tabs[Math.min(before, tabs.length - 1)]?.path ?? null;
    return { ...rest, activePath, peekPath: null, reveal: null, restored: null };
  });
}
