#!/usr/bin/env bun
import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { App } from "./App";
import { palette } from "./theme";

/**
 * Oberon — a tiny OpenTUI + React terminal app.
 *
 * The renderer is created with `screenMode: "alternate-screen"`, so every frame
 * is painted into the terminal's alternate screen buffer. When the app shuts
 * down (the quit key, or a termination signal) OpenTUI writes the restore
 * sequence that leaves the alternate buffer, which brings back the previous
 * terminal state — the main screen and its scrollback — exactly as it was.
 */
async function main() {
  const renderer = await createCliRenderer({
    // Paint into the alternate screen buffer; restored automatically on exit.
    screenMode: "alternate-screen",
    // The editor is a real textarea now, so Ctrl+C must reach it (and the
    // terminal) as a copy shortcut rather than tearing the app down. Quitting is
    // the app's own Ctrl+Q binding.
    exitOnCtrlC: false,
    // Terminal background behind the panel.
    backgroundColor: palette.background,
    // The welcome view plays a 30 fps video, and the terminal repaints it many
    // times a second. With the default `synchronizedOutput: "auto"` OpenTUI
    // drops the DEC mode 2026 wrapper whenever the terminal didn't report mode
    // 2026 support (or the app runs under tmux/screen/Zellij or over SSH), and
    // the terminal then paints each frame line-by-line as the rows land — the
    // video "flickers". Forcing `"always"` wraps every painted frame so the
    // terminal shows each frame whole, which is what kills the flicker.
    synchronizedOutput: "always",
  });

  const root = createRoot(renderer);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try {
      // Tear the React tree down first so effects clean up, then destroy the
      // renderer. destroy() writes the bytes that restore the terminal.
      root.unmount();
    } finally {
      renderer.destroy();
      // Wait for the restoration output to flush before the process exits.
      await renderer.closed;
    }
  };

  // Termination signals must also restore the terminal, so route them through
  // the same shutdown path.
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
