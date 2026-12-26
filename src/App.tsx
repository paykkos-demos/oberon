import { useKeyboard } from "@opentui/react";
import { MenuBar } from "./components/ui-elements/MenuBar";
import { WelcomeView } from "./components/views/WelcomeView";
import { CodeTreeView } from "./components/views/CodeTreeView";
import { useViewStore } from "./store/view";
import { useTreeStore } from "./store/tree";
import { useEditorStore } from "./store/editor";
import {
  useMenuBarStore,
  MENU_ITEMS,
  isMenuBarOpen,
  type MenuItemId,
} from "./store/menu-bar";
import { pickFolder } from "./utils/folder-picker";
import { palette } from "./theme";

interface AppProps {
  /** Called when the user asks to quit (Ctrl+Q, or the menu's "Exit"). */
  onExit: () => void;
}

/**
 * Root component. It reads the top-level view state from the view store and the
 * global key handling, then renders the menu bar above the active view.
 *
 * The active view lives in the view store (`src/store/view.ts`), the single
 * source of truth for which view is mounted, so no component keeps a private
 * copy of it: `App` reads the view straight from the store, and navigation is a
 * single action.
 *
 * ## The menu bar
 *
 * The menu bar is the workspace's menu: a one-row strip carrying the "File" menu,
 * shown above the code-tree view. It is hidden on the welcome screen, so the strip
 * only appears once there is a workspace to act on. Its state
 * — whether the dropdown is open, which option is highlighted — lives in the
 * menu-bar store (`src/store/menu-bar.ts`), and the `MenuBar` element renders it.
 * The menu is modal: while the dropdown is open it owns the keyboard, so the
 * global handler below routes the arrows, Enter, and Escape to it and every other
 * key is consumed, the same way the context menu owns the keyboard while it is
 * open.
 *
 * ## Keyboard handling
 *
 * OpenTUI has no per-node focus manager, so keyboard handling is done here with a
 * single global handler. While the menu bar's dropdown is open it is the first
 * gate: the arrows move its highlight, Enter activates the highlighted option,
 * and Escape closes it, and no key reaches the views beneath. Once the menu is
 * closed, Ctrl+Q is the one global quit binding; every other key is left free for
 * the focused panel, so the code editor can treat them as ordinary input. Each
 * view decides what its remaining keys mean (the "Continue" button on the welcome
 * view).
 *
 * ## A terminal resize must never destroy panel state
 *
 * OpenTUI owns terminal resize end to end, and it already does the right thing:
 * when the terminal changes size the renderer re-lays-out the whole renderable
 * tree (every `<box>`, `<text>`, `<textarea>` and `<image>` is told its new
 * geometry and its frame buffer is resized) and then repaints. None of that
 * touches React, so every piece of component state — a scrolled editor, an
 * edited buffer, an open folder in the tree, which panel has focus — survives a
 * resize untouched.
 *
 * That is the contract this file upholds: **a resize re-lays-out and repaints,
 * it never re-mounts.** The view is rendered directly from the store's state with
 * no resize-driven key, so nothing is ever torn down and rebuilt behind the
 * user's back. (An earlier revision tried to "fix" resize by remounting the
 * view on a debounced resize epoch; that threw away all panel state and was
 * reverted — the library's native resize path needs no help.)
 */
export function App({ onExit }: AppProps) {
  const view = useViewStore((s) => s.view);
  const navigate = useViewStore((s) => s.navigate);

  // Activate a menu option. "Open Folder" opens the OS's native folder picker;
  // when the user chooses a folder, the workspace changes — the tree is pointed at
  // the new folder and every open tab is closed, since the tabs belong to the
  // folder being left and do not travel to the new one. The app then navigates
  // into the code-tree view so the new root is on screen. A cancel, a failure, or
  // a platform with no picker resolves to nothing, and the menu item simply does
  // nothing. "Exit" runs the same shutdown path the quit key uses.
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
    // The menu bar's dropdown is modal: while it is open, it owns the keyboard,
    // and the keys below never run. The arrows move the highlight, Enter
    // activates the highlighted option, and Escape closes the menu; every other
    // key is consumed, so nothing leaks into the views beneath it.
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
          // Activate the highlighted option: the menu closes, then the option's
          // action runs. The highlight is read from the store at the moment of
          // the key, so the keyboard and the pointer drive one shared state.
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

    // Ctrl+Q is the one global quit binding. A bare `q`/`Escape`/`Ctrl+C` is
    // deliberately not one: those keys belong to the focused panel (the editor
    // types them, the terminal copies with them).
    const isQuit = key.name === "q" && key.ctrl;

    if (isQuit) {
      onExit();
      return;
    }

    // On the welcome screen, Enter/Space activates the focused "Continue"
    // control and navigates into the code-tree view.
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
      {/*
        The menu bar: the workspace's menu, one row tall, above the code-tree
        view. It is hidden on the welcome screen, so the strip only appears once
        there is a workspace to act on.
      */}
      {view === "code-tree" && (
        <MenuBar
          onOpenFolder={() => handleMenuItem("open-folder")}
          onExit={() => handleMenuItem("exit")}
        />
      )}

      {/*
        The active view, filling the space the menu bar leaves when it is showing.
        The wrapper takes the remaining height (`flexGrow`), and each view's own
        root fills it, so the menu bar's row never pushes the view off screen.
      */}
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