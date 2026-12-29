#!/usr/bin/env bun
import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { App } from "./app/App";
import { closeWindowWhenDone, findWindow, isOpenedByFinder, newShellTty, tallerWindow } from "./app/finder-window";
import { palette } from "./shared/theme";

async function main() {
  const finderTty = isOpenedByFinder() ? newShellTty(process.ppid) : undefined;
  if (finderTty) process.stdout.write(tallerWindow(process.stdout.columns, process.stdout.rows));
  const finderWindow = finderTty ? findWindow(finderTty) : undefined;

  const renderer = await createCliRenderer({
    screenMode: "alternate-screen",
    exitOnCtrlC: false,
    backgroundColor: palette.background,
    synchronizedOutput: "always",
  });

  const root = createRoot(renderer);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try {
      root.unmount();
    } finally {
      renderer.destroy();
      await renderer.closed;
      const windowId = await finderWindow;
      if (finderTty && windowId) closeWindowWhenDone(finderTty, windowId);
    }
  };

  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(signal, () => {
      void shutdown();
    });
  }

  root.render(<App onExit={shutdown} />);
}

main().catch((error) => {
  console.error("oberon failed to start:", error);
  process.exit(1);
});
