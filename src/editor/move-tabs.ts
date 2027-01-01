import path from "node:path";
import { languageOfFile } from "../highlighting/languages";
import { isInside, movedPath } from "../shared/moved-path";
import { isPixelFile } from "../pictures/picture-files";
import { useEditorStore } from "./editor-store";
import { isUnsaved, readTab } from "./editor-tab";

/** The tab that would share its path with a renamed file, such as one whose file was deleted. */
export function tabInTheWay(from: string, to: string): string | null {
  const { tabs } = useEditorStore.getState();
  return tabs.find((tab) => isInside(tab.path, to) && !isInside(tab.path, from))?.name ?? null;
}

/** The open tab of a file, or of one in a folder, with this path. The item itself may be gone. */
export function tabAt(file: string): string | null {
  return useEditorStore.getState().tabs.find((tab) => isInside(tab.path, file))?.name ?? null;
}

/** Gives the tabs of a renamed file, or of the files in a renamed folder, their new path. Everything else in them stays. */
export function moveTabs(from: string, to: string): void {
  const move = (file: string) => movedPath(file, from, to);
  const moveKeys = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).map(([file, value]) => [move(file), value]));
  const moveIn = <T extends { path: string }>(value: T | null) => value && { ...value, path: move(value.path) };

  useEditorStore.setState((state) => ({
    tabs: state.tabs.map((tab) => {
      if (!isInside(tab.path, from)) return tab;
      const file = move(tab.path);
      // A new ending can turn a text into a picture, or the other way round. Then the file has to be read again.
      if (isPixelFile(file) !== isPixelFile(tab.path) && !isUnsaved(tab)) return readTab(file);
      const name = path.basename(file);
      return { ...tab, path: file, name, filetype: languageOfFile(name) };
    }),
    activePath: state.activePath && move(state.activePath),
    peekPath: state.peekPath && move(state.peekPath),
    scrollOffsets: moveKeys(state.scrollOffsets),
    carets: moveKeys(state.carets),
    folds: moveKeys(state.folds),
    reveal: moveIn(state.reveal),
    restored: moveIn(state.restored),
  }));
}
