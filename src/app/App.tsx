import type { MenuItemId } from "../menus/menu-bar-store";
import { MenuBar } from "../menus/MenuBar";
import { APP_MARGIN, AppMargin } from "../shared/app-area";
import { palette } from "../shared/theme";
import { WelcomeView } from "../welcome/WelcomeView";
import { CodeTreeView } from "./CodeTreeView";
import { Modals } from "./Modals";
import { openFolderFromPicker } from "./open-folder";
import { stepHistory } from "./undo";
import { useAppKeys } from "./use-app-keys";
import { useDimming } from "./use-dimming";
import { useMousePointer } from "./use-mouse-pointer";
import { useViewStore } from "./view-store";

interface AppProps {
  onExit: () => void;
}

export function App({ onExit }: AppProps) {
  const { view, navigate } = useViewStore();

  const handleMenuItem = (id: MenuItemId) => {
    if (id === "open-folder") void openFolderFromPicker();
    else if (id === "exit") onExit();
    else stepHistory(id);
  };

  useAppKeys(handleMenuItem);
  useDimming();
  const showPointer = useMousePointer();

  return (
    <box width="100%" height="100%" padding={APP_MARGIN} backgroundColor={palette.background} onMouseMove={showPointer}>
      <AppMargin value={APP_MARGIN}>
        {/* Menus and modals are placed inside this box, so the margin is not part of it. */}
        <box flexGrow={1} minHeight={0} flexDirection="column">
          {view === "code-tree" && <MenuBar onActivate={handleMenuItem} />}
          <box width="100%" flexGrow={1} minHeight={0} flexDirection="column">
            {view === "code-tree" ? <CodeTreeView /> : <WelcomeView onContinue={() => navigate("code-tree")} />}
          </box>
          {view === "code-tree" && <Modals />}
        </box>
      </AppMargin>
    </box>
  );
}
