import { useState } from "react";
import { useKeyboard } from "@opentui/react";
import { WelcomeView } from "./components/views/WelcomeView";
import { CodeTreeView } from "./components/views/CodeTreeView";

interface AppProps {
  /** Called when the user asks to quit (q / Escape / Ctrl+C). */
  onExit: () => void;
}

/**
 * Root component. It owns the top-level view state and the global key handling,
 * then renders the active view.
 *
 * OpenTUI has no per-node focus manager, so keyboard handling is done here with a
 * single global handler: q / Escape / Ctrl+C always quit, and each view decides
 * what its remaining keys mean (the "Continue" button on the welcome view).
 */
export type View = "welcome" | "code-tree";

export function App({ onExit }: AppProps) {
  const [view, setView] = useState<View>("welcome");

  useKeyboard((key) => {
    const isQuit =
      key.name === "q" ||
      key.name === "escape" ||
      (key.name === "c" && key.ctrl);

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