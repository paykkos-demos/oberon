import { useState } from "react";
import { useKeyboard } from "@opentui/react";
import { WelcomeView } from "./components/views/WelcomeView";
import { CodeTreeView } from "./components/views/CodeTreeView";

interface AppProps {
  /** Called when the user asks to quit (Ctrl+Q). */
  onExit: () => void;
}

/**
 * Root component. It owns the top-level view state and the global key handling,
 * then renders the active view.
 *
 * OpenTUI has no per-node focus manager, so keyboard handling is done here with a
 * single global handler: Ctrl+Q always quits. Every other key — including the
 * letters and Escape that used to quit — is left free for the focused panel, so
 * the code editor can treat them as ordinary input. Each view decides what its
 * remaining keys mean (the "Continue" button on the welcome view).
 */
export type View = "welcome" | "code-tree";

export function App({ onExit }: AppProps) {
  const [view, setView] = useState<View>("welcome");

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
        setView("code-tree");
      }
    }
  });

  if (view === "code-tree") {
    return <CodeTreeView />;
  }

  return <WelcomeView onContinue={() => setView("code-tree")} />;
}