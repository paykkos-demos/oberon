import { useCallback, useEffect, useRef, useState } from "react";
import { useKeyboard, useOnResize } from "@opentui/react";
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

/**
 * How long the terminal must stay quiet before a resize is treated as settled.
 *
 * A resize re-lays-out every renderable, but the image renderables OpenTUI hands
 * the icon pipeline are configured once with the terminal's cell geometry and are
 * not re-set when the terminal changes under them — so after a resize the icons
 * render against stale dimensions and look broken. Re-rendering alone does not
 * fix this: the rasterized PNGs are memoized by reference, so a re-render hands
 * the <image> element the same bytes and OpenTUI's setter skips the reconfigure.
 * The only way to force the renderables to be rebuilt is to remount the view,
 * which this component does by bumping an epoch used as the view's React key.
 */
const RESIZE_DEBOUNCE_MS = 150;

export function App({ onExit }: AppProps) {
  const [view, setView] = useState<View>("welcome");

  // Bumped once each time a resize settles. It is used as the key on the
  // rendered view, so every settle tears the whole view down and rebuilds it,
  // recreating the image renderables against the terminal's new geometry.
  const [resizeEpoch, setResizeEpoch] = useState(0);
  const resizeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce the terminal's resize events. Each event re-arms the timer, so the
  // epoch is only bumped once the terminal has been quiet for RESIZE_DEBOUNCE_MS
  // — a burst of resizes (dragging a window edge) collapses into a single
  // rebuild rather than one per event.
  const handleResize = useCallback(() => {
    if (resizeTimer.current !== null) {
      clearTimeout(resizeTimer.current);
    }
    resizeTimer.current = setTimeout(() => {
      resizeTimer.current = null;
      setResizeEpoch((epoch) => epoch + 1);
    }, RESIZE_DEBOUNCE_MS);
  }, []);

  useOnResize(handleResize);

  // Cancel any pending rebuild timer if the app tears down mid-debounce.
  useEffect(() => {
    return () => {
      if (resizeTimer.current !== null) {
        clearTimeout(resizeTimer.current);
      }
    };
  }, []);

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

  // The epoch is part of the key, so a settled resize rebuilds the whole view
  // from scratch instead of reusing renderables that were configured against the
  // terminal's old geometry.
  const viewKey = `${view}:${resizeEpoch}`;

  if (view === "code-tree") {
    return <CodeTreeView key={viewKey} />;
  }

  return <WelcomeView key={viewKey} onContinue={() => setView("code-tree")} />;
}