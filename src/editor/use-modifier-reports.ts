import { useCallback, useEffect, useRef } from "react";
import { buildKittyKeyboardFlags } from "@opentui/core";
import { useRenderer } from "@opentui/react";

const NORMAL_KEYS = buildKittyKeyboardFlags({});
const KEYS_WITH_MODIFIERS = buildKittyKeyboardFlags({ events: true, allKeysAsEscapes: true, reportText: true });

const terminalIgnoresModifiers = process.platform === "darwin" && process.env.TERM_PROGRAM === "WezTerm";

export function useModifierReports(): (enabled: boolean) => void {
  const renderer = useRenderer();
  const enabledRef = useRef(false);

  const setEnabled = useCallback(
    (enabled: boolean) => {
      if (terminalIgnoresModifiers || enabled === enabledRef.current || renderer.isDestroyed || !renderer.useKittyKeyboard) return;
      enabledRef.current = enabled;
      renderer.enableKittyKeyboard(enabled ? KEYS_WITH_MODIFIERS : NORMAL_KEYS);
    },
    [renderer],
  );

  useEffect(() => () => setEnabled(false), [setEnabled]);
  return setEnabled;
}
