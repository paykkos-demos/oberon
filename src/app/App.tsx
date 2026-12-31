import type { MenuItemId } from "../menus/menu-bar-store";
import { MenuBar } from "../menus/MenuBar";
import { palette } from "../shared/theme";
import { WelcomeView } from "../welcome/WelcomeView";
import { CodeTreeView } from "./CodeTreeView";
import { Modals } from "./Modals";
import { openFolderFromPicker } from "./open-folder";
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
    else onExit();
  };

  useAppKeys(handleMenuItem);
  useDimming();
  const showPointer = useMousePointer();

  return (
    <box width="100%" height="100%" flexDirection="column" backgroundColor={palette.background} onMouseMove={showPointer}>
      {view === "code-tree" && <MenuBar onActivate={handleMenuItem} />}
      <box width="100%" flexGrow={1} flexDirection="column">
        {view === "code-tree" ? <CodeTreeView /> : <WelcomeView onContinue={() => navigate("code-tree")} />}
      </box>
      {view === "code-tree" && <Modals />}
    </box>
  );
}
