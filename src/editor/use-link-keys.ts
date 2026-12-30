import { useEffect } from "react";
import { useKeyboard, useRenderer } from "@opentui/react";

const CTRL_KEYS = ["leftctrl", "rightctrl"];
const ALT_KEYS = ["leftalt", "rightalt"];
const MODIFIER_KEY = /^(left|right)(ctrl|shift|alt|super|hyper|meta)$/;

interface LinkKeys {
  onCtrl: (held: boolean) => void;
  onAlt: () => void;
  onLeave: () => void;
}

export function useLinkKeys({ onCtrl, onAlt, onLeave }: LinkKeys): void {
  const renderer = useRenderer();

  useKeyboard(
    (key) => {
      if (CTRL_KEYS.includes(key.name)) onCtrl(key.eventType !== "release");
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
