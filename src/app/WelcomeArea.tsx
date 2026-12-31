import os from "node:os";
import { useMemo, useState } from "react";
import { useKeyboard } from "@opentui/react";
import { wrapHighlight } from "../menus/highlight";
import { handleMenuKey } from "../menus/menu-keys";
import { menuItemForKey } from "../menus/menu-shortcuts";
import { useAppArea } from "../shared/app-area";
import { isModalOpen } from "../shared/modal-store";
import { CHOOSE_ID, folderEntries, type FolderEntry } from "../welcome/folder-entries";
import { isSameFolder, readRecentFolders } from "../welcome/recent-folders";
import { FIXED_ENTRIES, welcomeLayout } from "../welcome/welcome-layout";
import { WelcomeView } from "../welcome/WelcomeView";
import { chooseFolder, openFolder } from "./open-folder";

const HOME_NOTE = "macOS may ask for access here";

/** Connects the welcome screen to the recent folders, the system's dialog and the keyboard. */
export function WelcomeArea() {
  const { width, height } = useAppArea();
  const [recent] = useState(readRecentFolders);
  const [chosen, setChosen] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const hasNote = process.platform === "darwin" && isSameFolder(process.cwd(), os.homedir());
  const layout = welcomeLayout(width, height, hasNote);
  const all = useMemo(() => folderEntries(process.cwd(), chosen, recent), [chosen, recent]);
  const entries = all.slice(0, FIXED_ENTRIES + layout.recentCount);
  // A folder that is hidden in a lower window is not selected anymore.
  const activeIndex = entries.findIndex((entry) => entry.id === activeId);
  const folder = entries[activeIndex]?.folder ?? null;

  const choose = async () => {
    const dir = await chooseFolder();
    if (dir === null) return;
    setChosen(dir);
    setActiveId(CHOOSE_ID);
  };
  const activate = (entry: FolderEntry) => {
    if (entry.id === CHOOSE_ID) void choose();
    else setActiveId(entry.id);
  };
  const proceed = () => {
    if (folder !== null) openFolder(folder);
    else if (activeId === CHOOSE_ID) void choose();
  };

  useKeyboard((key) => {
    if (isModalOpen()) return;
    if (menuItemForKey(key) === "open-folder") void choose();
    if (key.name === "space") proceed();
    handleMenuKey(key, {
      moveHighlight: (delta) => {
        const next = activeIndex === -1 && delta < 0 ? -1 : activeIndex + delta;
        setActiveId(entries[wrapHighlight(next, entries.length)].id);
      },
      activate: proceed,
      closeMenu: () => {},
    });
  });

  return (
    <WelcomeView
      layout={layout}
      entries={entries}
      activeId={activeId}
      note={HOME_NOTE}
      canContinue={folder !== null}
      onActivate={activate}
      onContinue={proceed}
    />
  );
}
