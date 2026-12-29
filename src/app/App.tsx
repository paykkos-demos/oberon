import { useKeyboard } from "@opentui/react";
import { MenuBar } from "../menus/MenuBar";
import { WelcomeView } from "../welcome/WelcomeView";
import { CodeTreeView } from "./CodeTreeView";
import { useViewStore } from "./view-store";
import { useTreeStore } from "../file-tree/tree-store";
import { useEditorStore } from "../editor/editor-store";
import {
  useMenuBarStore,
  MENU_ITEMS,
  isMenuBarOpen,
  type MenuItemId,
} from "../menus/menu-bar-store";
import { pickFolder } from "../menus/folder-picker";
import { palette } from "../shared/theme";

interface AppProps {
  onExit: () => void;
}

export function App({ onExit }: AppProps) {
  const view = useViewStore((s) => s.view);
  const navigate = useViewStore((s) => s.navigate);

  const handleMenuItem = (id: MenuItemId) => {
    if (id === "open-folder") {
      void (async () => {
        const dir = await pickFolder();
        if (dir !== null) {
          useEditorStore.getState().closeAll();
          useTreeStore.getState().openFolder(dir);
          navigate("code-tree");
        }
      })();
    } else {
      onExit();
    }
  };

  useKeyboard((key) => {
    if (isMenuBarOpen()) {
      switch (key.name) {
        case "up":
          useMenuBarStore.getState().moveHighlight(-1);
          break;
        case "down":
          useMenuBarStore.getState().moveHighlight(1);
          break;
        case "return":
        case "linefeed": {
          const { highlightedIndex } = useMenuBarStore.getState();
          const item = MENU_ITEMS[highlightedIndex];
          useMenuBarStore.getState().closeMenu();
          if (item) handleMenuItem(item.id);
          break;
        }
        case "escape":
          useMenuBarStore.getState().closeMenu();
          break;
      }
      key.preventDefault();
      return;
    }

    const isQuit = key.name === "q" && key.ctrl;

    if (isQuit) {
      onExit();
      return;
    }

    if (view === "welcome") {
      const isActivate = key.name === "return" || key.name === "space";
      if (isActivate) {
        navigate("code-tree");
      }
    }
  });

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={palette.background}
    >
      {view === "code-tree" && (
        <MenuBar
          onOpenFolder={() => handleMenuItem("open-folder")}
          onExit={() => handleMenuItem("exit")}
        />
      )}

      <box width="100%" flexGrow={1} flexDirection="column">
        {view === "code-tree" ? (
          <CodeTreeView />
        ) : (
          <WelcomeView onContinue={() => navigate("code-tree")} />
        )}
      </box>
    </box>
  );
}
