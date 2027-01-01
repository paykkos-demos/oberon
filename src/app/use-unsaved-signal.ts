import { useEffect, useRef } from "react";
import { useRenderer } from "@opentui/react";
import { useEditorStore } from "../editor/editor-store";
import { isUnsaved } from "../editor/editor-tab";
import { writeBetweenFrames } from "./write-between-frames";

/** The variable that `terminal/mac-menu.patch` reads. Its value is Base64. */
const sequence = (hasUnsaved: boolean) => `\x1b]1337;SetUserVar=oberon_unsaved=${btoa(hasUnsaved ? "1" : "0")}\x07`;

/** Only the terminal of the macOS app is told, because no other one does anything with it. */
const isListening = () => process.platform === "darwin" && process.env.TERM_PROGRAM === "WezTerm";

/**
 * Tells the terminal whether there are unsaved files. macOS asks the terminal, not Oberon, if the app can be ended
 * from the Dock or at logout, and the terminal has to answer at once.
 */
export function useUnsavedSignal(): void {
  const renderer = useRenderer();
  const hasUnsaved = useEditorStore((state) => state.tabs.some(isUnsaved));
  const toldRef = useRef(false);

  useEffect(() => {
    if (!isListening()) return;
    void writeBetweenFrames(renderer, () => {
      const now = useEditorStore.getState().tabs.some(isUnsaved);
      if (now === toldRef.current) return undefined;
      toldRef.current = now;
      return sequence(now);
    });
  }, [renderer, hasUnsaved]);
}
