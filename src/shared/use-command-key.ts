import { useEffect } from "react";
import { useKeyboard, useRenderer } from "@opentui/react";
import { setCommandHeld } from "./primary-modifier";

const COMMAND_KEYS = ["leftsuper", "rightsuper"];

/** Notes whether Cmd is held, in terminals that report the key on its own. */
export function useCommandKey(): void {
  const renderer = useRenderer();

  useKeyboard(
    (key) => {
      if (COMMAND_KEYS.includes(key.name)) setCommandHeld(key.eventType !== "release");
      else if (key.eventType !== "release") setCommandHeld(key.super === true);
    },
    { release: true },
  );

  useEffect(() => {
    // The release goes to another window after a switch with Cmd+Tab.
    const forget = () => setCommandHeld(false);
    renderer.on("blur", forget);
    return () => {
      renderer.off("blur", forget);
      forget();
    };
  }, [renderer]);
}
