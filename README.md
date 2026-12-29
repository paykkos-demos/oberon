# oberon

A **mouse-first** terminal-based IDE that lives in your terminal. It is built with
**Bun**, **React**, and **OpenTUI** (`@opentui/core` / `@opentui/react`), and it
paints everything — including file and syntax icons — into the terminal's
**alternate screen buffer**, so quitting (or crashing, or receiving a signal)
always restores your previous terminal state, main screen and scrollback included.

> [!WARNING]
> **Oberon is not production-ready.** It is an early, actively-changing project.
> Expect rough edges, breaking changes, and incomplete features.

## Mouse-first, by design

Oberon is driven primarily by the **mouse**. You click to move focus between
panels, scroll with the wheel, and select with the pointer. The keyboard is a
secondary input: `Ctrl+Q` quits, and the focused panel decides what the other
keys mean.

Because it is mouse-first, Oberon leans on terminal features that not every
terminal supports — most importantly **inline images**, which it uses to draw
file-type and syntax icons.

## Recommended terminal

We highly recommend **[iTerm2](https://iterm2.com)**. It supports everything
Oberon relies on: inline images for the icon set, full mouse reporting, and the
right-click events the file tree's context menu depends on.

> [!IMPORTANT]
> iTerm2 opens its own context menu on right-click by default, which intercepts
> the event before it reaches Oberon. For Oberon's right-click to work, enable
> **Settings → Pointer → "Right click reported to apps, does not open menu"**.

## Images and icons

Oberon renders its file-type and syntax icons as **inline images**, drawn through
OpenTUI's image pipeline. Because of that, the full visual experience depends on
running in a terminal that supports an inline image protocol.

Two terminals are known to give Oberon its intended look:

| Terminal | Image support |
| --- | --- |
| **iTerm2** | Kitty / Sixel |
| **Konsole (KDE)** | Sixel |

On systems whose terminal has no image support, we **may bundle a standalone**
so the full experience is available regardless of the host terminal.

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

Press `Ctrl+Q` to quit.

## Documentation

The [documentation](docs/README.md) covers how to use Oberon, how it is built and how
to work on it. Edits cannot be saved to disk yet; see the
[current limits](docs/user-guide.md#current-limits).

## How it works

- `src/index.tsx` creates the CLI renderer with `screenMode: "alternate-screen"`,
  mounts the React tree, and routes the quit key and termination signals
  (`SIGINT` / `SIGTERM` / `SIGHUP`) through a single `shutdown` path.
  `renderer.destroy()` plus awaiting `renderer.closed` guarantees the
  terminal-restoration bytes are flushed before the process exits.
- `src/App.tsx` is the root component. It owns the top-level view state and a
  single global `useKeyboard` handler: `Ctrl+Q` always quits, and every other key
  is left to the focused panel.
- `src/components/views/` composes the screens. `CodeTreeView` arranges the file
  tree and code editor side by side and owns which panel has focus.
- `src/components/ui-elements/` holds the panels themselves:
  - `FileTreePanel` lists files and directories with Seti icons.
  - `CodeEditorPanel` wraps OpenTUI's `<textarea>`, injects syntax highlighting,
    and connects OpenTUI's scrollbars to it.
- `src/utils/icons/` resolves and rasterizes the Seti icon set (the same set
  VSCode's Seti theme uses) to PNG via `@resvg/resvg-js`.
- `src/theme.ts` is the single source of truth for the color palette;
  `src/syntax.ts` and `src/token-style.ts` define how tokens are styled.
