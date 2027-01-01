import { useRenderer } from "@opentui/react";
import type { MenuItemId } from "../menus/menu-bar-store";
import { ContextMenu } from "../menus/ContextMenu";
import { MenuBar } from "../menus/MenuBar";
import { isTextCommand } from "../menus/text-menu-items";
import { APP_MARGIN, AppMargin } from "../shared/app-area";
import { palette } from "../shared/theme";
import { CodeTreeView } from "./CodeTreeView";
import { requestExit } from "./leave-files";
import { Modals } from "./Modals";
import { openFolderFromPicker } from "./open-folder";
import { saveActiveTab, saveAllTabs } from "./save-files";
import { runTextCommand } from "./text-commands";
import { stepHistory } from "./undo";
import { useAppKeys } from "./use-app-keys";
import { useDimming } from "./use-dimming";
import { useMousePointer } from "./use-mouse-pointer";
import { useTextMenu } from "./use-text-menu";
import { useUnsavedSignal } from "./use-unsaved-signal";
import { useViewStore } from "./view-store";
import { WelcomeArea } from "./WelcomeArea";

interface AppProps {
  onExit: () => void;
}

export function App({ onExit }: AppProps) {
  const view = useViewStore((state) => state.view);
  const renderer = useRenderer();

  /** Returns false if the entry does not apply to what has the focus. */
  const handleMenuItem = (id: MenuItemId): boolean => {
    if (isTextCommand(id)) return runTextCommand(renderer, id);
    if (id === "open-folder") void openFolderFromPicker();
    else if (id === "save") saveActiveTab();
    else if (id === "save-all") saveAllTabs();
    else if (id === "exit") requestExit(onExit);
    else stepHistory(id);
    return true;
  };

  useAppKeys(handleMenuItem);
  useDimming();
  useUnsavedSignal();
  const showPointer = useMousePointer();
  const openTextMenu = useTextMenu();

  return (
    <box
      width="100%"
      height="100%"
      padding={APP_MARGIN}
      backgroundColor={palette.background}
      onMouseMove={showPointer}
      onMouseUp={openTextMenu}
    >
      <AppMargin value={APP_MARGIN}>
        {/* Menus and modals are placed inside this box, so the margin is not part of it. */}
        <box flexGrow={1} minHeight={0} flexDirection="column">
          {view === "code-tree" && <MenuBar onActivate={handleMenuItem} />}
          <box width="100%" flexGrow={1} minHeight={0} flexDirection="column">
            {view === "code-tree" ? <CodeTreeView /> : <WelcomeArea />}
          </box>
          <Modals />
          <ContextMenu />
        </box>
      </AppMargin>
    </box>
  );
}
