import { useEffect } from "react";
import { useKeyboard, useRenderer } from "@opentui/react";

const CTRL_KEYS = ["leftctrl", "rightctrl"];
const COMMAND_KEYS = ["leftsuper", "rightsuper"];
const PRIMARY_KEYS = process.platform === "darwin" ? [...COMMAND_KEYS, ...CTRL_KEYS] : CTRL_KEYS;
const ALT_KEYS = ["leftalt", "rightalt"];
const MODIFIER_KEY = /^(left|right)(ctrl|shift|alt|super|hyper|meta)$/;

interface LinkKeys {
  onPrimary: (held: boolean) => void;
  onAlt: () => void;
  onLeave: () => void;
}

export function useLinkKeys({ onPrimary, onAlt, onLeave }: LinkKeys): void {
  const renderer = useRenderer();

  useKeyboard(
    (key) => {
      if (PRIMARY_KEYS.includes(key.name)) onPrimary(key.eventType !== "release");
      else if (key.eventType === "release") return;
      else if (ALT_KEYS.includes(key.name)) onAlt();
      else if (!MODIFIER_KEY.test(key.name)) onLeave();
    },
    { release: true },
  );

  useEffect(() => {
    renderer.on("blur", onLeave);
    return () => {
      renderer.off("blur", onLeave);
    };
  });
}
