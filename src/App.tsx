import { useKeyboard } from "@opentui/react";
import { HelloPanel } from "./components/HelloPanel";

interface AppProps {
  /** Called when the user asks to quit (q / Escape / Ctrl+C). */
  onExit: () => void;
}

/**
 * Root component. It fills the terminal, centers the hello-world panel, and
 * wires up the keys that quit the app.
 */
export function App({ onExit }: AppProps) {
  useKeyboard((key) => {
    const isQuit =
      key.name === "q" ||
      key.name === "escape" ||
      (key.name === "c" && key.ctrl);

    if (isQuit) {
      onExit();
    }
  });

  return (
    <box
      width="100%"
      height="100%"
      alignItems="center"
      justifyContent="center"
      backgroundColor="#1a1b26"
    >
      <HelloPanel />
    </box>
  );
}
