# oberon

A tiny terminal app built with **Bun**, **React**, and **OpenTUI** (`@opentui/core` / `@opentui/react`).

It renders a rounded, centered "hello world" panel into the terminal's **alternate screen buffer**, so quitting (or crashing, or receiving a signal) always restores your previous terminal state — main screen and scrollback included.

## Requirements

- [Bun](https://bun.sh) >= 1.x

## Install

```bash
bun install
```

## Run

```bash
bun run start   # or: bun src/index.tsx
bun run dev     # with --watch
bun run typecheck
```

Press `q`, `Esc`, or `Ctrl+C` to quit.

## How it works

- `src/index.tsx` creates the CLI renderer with `screenMode: "alternate-screen"`, mounts the React tree, and routes quit keys and termination signals (`SIGINT` / `SIGTERM` / `SIGHUP`) through a single `shutdown` path. `renderer.destroy()` plus awaiting `renderer.closed` guarantees the terminal-restoration bytes are flushed before the process exits.
- `src/App.tsx` fills the terminal and centers the panel with a flexbox, and wires `useKeyboard` to the quit handler.
- `src/components/HelloPanel.tsx` is the panel itself: a rounded, titled box that shrink-wraps an ASCII `Hello, World!` headline rendered in the `grid` font, plus a muted quit hint. Because the box has no explicit width, it sizes to its widest child and never stretches to the terminal's full width.
- `scripts/verify.tsx` is a dev-only harness that renders the app in an in-memory 80x24 terminal (`createTestRenderer`) and prints the captured frame, so the layout can be verified without a real terminal. It is not part of the shipped app.
