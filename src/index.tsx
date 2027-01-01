#!/usr/bin/env bun
import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { disconnectAgent } from "./agent/agent-store";
import { App } from "./app/App";
import { moveToOwnTerminal } from "./app/own-terminal";
import { restorePointer } from "./app/show-pointer";
import { setTrash, systemTrash } from "./file-tree/trash";
import { stopLanguageServer } from "./language/find-definition";
import { closeClipboard, setClipboard, systemClipboard } from "./shared/clipboard";
import { palette } from "./shared/theme";

async function main() {
  moveToOwnTerminal();

  const renderer = await createCliRenderer({
    screenMode: "alternate-screen",
    exitOnCtrlC: false,
    backgroundColor: palette.background,
    synchronizedOutput: "always",
  });

  setClipboard(systemClipboard(renderer));
  setTrash(systemTrash);
  const root = createRoot(renderer);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    stopLanguageServer();
    disconnectAgent();
    void closeClipboard();
    try {
      root.unmount();
    } finally {
      renderer.destroy();
      await renderer.closed;
      restorePointer();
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
