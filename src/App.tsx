import { useKeyboard } from "@opentui/react";
import { useViewStore } from "./store/view";
import { WelcomeView } from "./components/views/WelcomeView";
import { CodeTreeView } from "./components/views/CodeTreeView";

interface AppProps {
  /** Called when the user asks to quit (Ctrl+Q). */
  onExit: () => void;
}

/**
 * Root component. It reads the top-level view state from the view store and the
 * global key handling, then renders the active view.
 *
 * The active view lives in the view store (`src/store/view.ts`), the single
 * source of truth for which view is mounted, so no component keeps a private
 * copy of it: `App` reads the view straight from the store, and navigation is a
 * single action.
 *
 * OpenTUI has no per-node focus manager, so keyboard handling is done here with a
 * single global handler: Ctrl+Q always quits. Every other key — including the
 * letters and Escape that used to quit — is left free for the focused panel, so
 * the code editor can treat them as ordinary input. Each view decides what its
 * remaining keys mean (the "Continue" button on the welcome view).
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

  useKeyboard((key) => {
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

  if (view === "code-tree") {
    return <CodeTreeView />;
  }

  return <WelcomeView onContinue={() => navigate("code-tree")} />;
}
