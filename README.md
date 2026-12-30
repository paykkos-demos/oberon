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
secondary input: `Ctrl+W` (`Cmd+W` on macOS) quits, and the focused panel decides what the other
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

Three terminals are known to give Oberon its intended look:

| Terminal | Image support |
| --- | --- |
| **iTerm2** | Kitty / Sixel |
| **Konsole (KDE)** | Sixel |
| **WezTerm** | Kitty |

The [standalone apps](docs/standalone-apps.md) bring their own terminal, WezTerm, so the
full experience does not depend on the host terminal.

## Requirements

- [Bun](https://bun.sh) >= 1.5 (`bun lint` does not exist in older versions)

## Install

```bash
bun install
```

## Run

```bash
bun run start   # or: bun src/index.tsx
bun run dev     # with --watch
bun run typecheck
bun lint
```

Press `Ctrl+W` to quit, or `Cmd+W` on macOS.

## Build standalone apps

```bash
bun run build:terminal      # once, on a Mac: the terminal for all apps
bun run build               # macOS, Linux and Windows, for x64 and arm64
bun run build macos-arm64   # only one
```

The apps are written to `dist/`, open in their own window and run without Bun installed. See
[Standalone apps](docs/standalone-apps.md).

## Documentation

The [documentation](docs/README.md) covers how to use Oberon, how it is built and how
to work on it. Edits cannot be saved to disk yet; see the
[current limits](docs/user-guide.md#current-limits).

## How it works

`src/index.tsx` creates the renderer on the alternate screen, mounts `src/app/App.tsx`
and restores the terminal on exit. The code is grouped by feature: `src/editor/`,
`src/file-tree/`, `src/menus/` and so on. See the
[architecture](docs/architecture.md).
