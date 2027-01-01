# Standalone apps

`bun run build` compiles Oberon into one executable per platform with
`bun build --compile`, and puts the terminal [WezTerm](https://github.com/wezterm/wezterm)
next to it. The user installs nothing: a double-click opens Oberon in its own window.

| Target | For |
|---|---|
| `macos-arm64` | Macs with Apple silicon |
| `linux-x64`, `linux-arm64` | Most Linux distributions (glibc) |
| `windows-x64`, `windows-arm64` | Windows |

There is no app for Macs with Intel.

Name one or more targets to build only those. The first build downloads Bun and WezTerm.
Every target can be built on any system, but only a Mac can sign the macOS apps, and Macs
with Apple silicon do not open unsigned ones.

| Result | Double-click | Runs in the current terminal |
|---|---|---|
| `dist/macos-*` | `Oberon.app` | `Oberon.app/Contents/MacOS/oberon` |
| `dist/linux-*` | `oberon` | `oberon` |
| `dist/windows-*` | `Oberon.exe` | `bin\oberon.exe` |

Windows on ARM uses the x64 WezTerm, which Windows emulates. A double-click starts Oberon in the home
folder, but the [welcome screen](welcome-screen.md) asks before it opens one.

**Always ship the `licenses` folder with the app.** OpenTUI's library contains FFmpeg,
whose license requires it, and so do WezTerm, its fonts and TypeScript. In `Oberon.app` it is in
`Contents/Resources`.

## How it works

`scripts/targets.ts` lists the targets, and `scripts/build.ts` builds them:

- It installs the native packages for macOS, Linux and Windows into `node_modules`. The versions
  come from `bun.lock`.
- `@resvg/resvg-js` picks its native package when it runs, which would embed all of
  them. A small plugin replaces that choice with the package for the target.
- `OPENTUI_LIBC` is fixed to `glibc`, which keeps OpenTUI's package for Alpine out of the Linux apps.
- The apps ignore `.env` and `bunfig.toml`. Bun would otherwise load them from the folder
  the user opens, and a `bunfig.toml` can run code.

### Leaving out what Oberon does not use

`scripts/unused-parts.ts` lists what the build leaves out:

- `trim` in `scripts/build.ts` removes Bun's command line, and `unusedBunFeatures` names
  more parts of Bun to remove. Using one of them, for example `Bun.serve` or `WebAssembly`,
  works from source and in the tests, but throws `ERR_FEATURE_REMOVED` in the apps. Take the
  feature off the list before using it.
- `withoutTreeSitter` replaces OpenTUI's syntax parsers with empty files, because Oberon
  colors code with `ts-syntax-highlighter`. OpenTUI's `<code>`, `<markdown>` and `<diff>`
  elements need the parsers, and WebAssembly.
- `process.env.DEV` is fixed to `false`, which drops the React developer tools.
- `strip` removes the symbol table from WezTerm in the macOS apps, before signing. It only
  runs on a Mac.

Bun's trimming is experimental, so run the built app after updating Bun or OpenTUI. The apps
do not use Bun's ahead-of-time compiler: it saves no more space here, cannot build for other
platforms, and Bun's docs warn that it can run untyped npm code more slowly.

The [search worker](search.md#the-search) is a second entry point of the build. A new worker has to be added
there too.

Embedded files are in a different place than in the source tree. Read them through
`src/shared/asset-paths.ts`, and add new ones to `assets` in `scripts/build.ts` too. Native
code cannot open them: read the file and pass its bytes.

## The bundled terminal

- `scripts/wezterm.ts` downloads a fixed WezTerm release into `node_modules/.cache`, checks
  its checksum and picks the files the app needs. `scripts/archives.ts` unpacks them without
  other tools, and keeps only one half of the universal Mac program.
- `scripts/layout.ts` says where each file goes. `scripts/mac-app.ts` writes `Info.plist`
  and signs the app without a developer identity.
- `assets/wezterm.lua` holds WezTerm's settings: window size, fonts, keys and mouse. Its
  background must match `palette.background`. WezTerm's own shortcuts are off, except paste,
  text size and the usual Mac ones.
- Zooming changes WezTerm's text size. `adjust_window_size_when_changing_font_size` is off, so
  the window keeps its size and Oberon gets more or fewer cells, as in any resize. Zooming in
  is bound to `=` and to `+`, with and without Shift, because keyboard layouts differ: on a
  German one, `+` has its own key.
- `bypass_mouse_reporting_modifiers` is set to a combination nobody presses. By default
  WezTerm keeps Shift+click and Shift+wheel for itself, and Oberon uses both.
- On macOS, WezTerm does not report Shift, Ctrl and Cmd on their own, but Oberon needs them for the
  [input of the agent](agent-mode.md#output-and-input), and for [links and clicks](architecture.md#cmd-and-ctrl). The `update-status` handler runs whenever a modifier key
  changes, and sends Oberon the key codes for pressing and releasing them. Cmd+W, Cmd+Q, Cmd+O, Cmd+S, Option+Cmd+S, Cmd+Z, Shift+Cmd+Z, Cmd+X, Cmd+C and
  Cmd+A are sent as key codes too. WezTerm handles the paste key itself and sends the text.
  WezTerm's own quit key would close Oberon without its question about unsaved files. Closing the window, or Quit in the menu bar of macOS, still does.
- `hyperlink_rules` is empty. By default WezTerm finds addresses itself and underlines the one
  under the pointer. Oberon colors and underlines links on its own, see
  [Links](code-editor.md#links).

On macOS and Linux, `moveToOwnTerminal` (`src/app/own-terminal.ts`) runs first. Without a
terminal, it replaces the process with WezTerm, which starts Oberon again inside its window.
On Windows, `Oberon.exe` is WezTerm itself. It reads the `wezterm.lua` next to it.

To update WezTerm, change the version and the checksums in `scripts/wezterm.ts`.

## The TypeScript server

`addTypeScript` in `scripts/build.ts` copies the [language server](language-server.md) and
TypeScript's own type files into a `typescript` folder, about 29 MB: in `Oberon.app` under
`Contents/Resources`, elsewhere next to the Oberon program. The type files must stay next to
the server.

## The icon

The icon shows Uranus' moon Oberon, from the same Blender scene as the welcome screen.
`assets/icon/icon.svg` adds the background and the stars. `scripts/icon.ts` draws every
size, `scripts/mac-app.ts` adds them to `Oberon.app`, and `scripts/windows-app.ts` puts the
icon and the name into `Oberon.exe`.

To render the moon again, run:

```bash
blender -b --factory-startup blender/oberon_uranus_v3.blend -P assets/icon/render-moon.py
```

## The mouse pointer

No WezTerm release lets a program change the mouse pointer (`OSC 22`), so Oberon patches it with
`terminal/mouse-pointer.patch`. It is based on
[WezTerm pull request 6292](https://github.com/wezterm/wezterm/pull/6292), and adds:

- The X11 names that iTerm2 knows, next to the CSS names of kitty and Ghostty. Oberon sends the CSS
  names here.
- The pointer changes at once, not at the next mouse move.
- More names to look for in Linux pointer themes.
- A compiler flag, without which WezTerm's zlib does not compile with new versions of Xcode.

## Closing the window

The system asks the terminal, not Oberon, to close the window, and wants the answer at once. By default, WezTerm then ends
Oberon, and unsaved changes are lost. `terminal/unsaved-files.patch` prevents that on every platform:

- `useUnsavedSignal` (`src/app/use-unsaved-signal.ts`) tells the terminal whenever there start or stop to be unsaved files, with the
  variable `oberon_unsaved` (`OSC 1337`, `SetUserVar`). Only WezTerm gets it.
- Without unsaved files, the window closes at once. Otherwise it stays, and the patch sends the key that quits: Cmd+Q on macOS and
  Ctrl+W elsewhere. Oberon then [asks](code-editor.md#leaving-unsaved-files), and a minimized window comes back. Wayland does not let a program bring it back.
- If Oberon hangs while there are unsaved files, it cannot answer. Only the system's task manager ends it then.
- On Windows and Linux, logging out and shutting down still end Oberon without a question.

## The menu bar of macOS

WezTerm fills the menu bar with its own menus, which open tabs, windows and splits, and has no setting
against it. `terminal/mac-menu.patch` replaces them. macOS always shows a menu with the name of the app, so
this one is left, with **About**, **Hide**, **Hide Others**, **Show All** and **Quit**.

- **Quit** does what Cmd+Q does in `wezterm.lua`: it sends the key to Oberon, which asks about
  [unsaved files](code-editor.md#leaving-unsaved-files). If the window is minimized, it comes back first.
- **Quit** in the Dock's menu, a logout and a shutdown do not go through this menu. macOS asks the terminal if it can end.
  The patch lets Oberon [ask about unsaved files](#closing-the-window) first. A logout or shutdown then stops, as with other
  Mac apps, and has to be started again.
- Cmd+C, Cmd+V and the other keys do not need a menu. They come from `wezterm.lua`.
- **New Window** is gone from the Dock's menu. A file that is opened with Oberon no longer starts a tab of the terminal.

WezTerm has no menus on Windows and Linux. Its tab bar and its own shortcuts are off in `wezterm.lua` on all platforms.

## Building the patched terminal

**Run `bun run build:terminal` once before `bun run build`, and again after changing a patch.** It
builds the terminal for every platform, or only for the named ones: `macos-arm64`,
`linux-arm64`, `linux-x64` and `windows`. What is already built is skipped. `bun run build` then uses
the results. For a missing one, it prints a warning and uses the original WezTerm, whose pointer is
always an arrow, which closes without a question, and which has its own menus on macOS.

It needs a Mac with Xcode's command line tools, and Apple silicon for Linux and Windows. Everything
goes to `~/.cache/oberon-wezterm`, and nothing outside that folder changes. The folder needs about
25 GB. To start over, delete it.

| File | Job |
|---|---|
| `scripts/build-terminal.ts` | Gets WezTerm's source, applies the patches, and starts the builds that are missing |
| `scripts/terminal-mac.ts` | Builds the macOS version on the Mac itself |
| `scripts/terminal-vm.ts` | Starts a virtual machine with Ubuntu for the others, and stops it afterwards |
| `scripts/patched-wezterm.ts` | Lists the patches and says where the results are. The folder's name comes from the patches, and `mac-menu.patch` only counts for macOS |
| `terminal/linux-vm.yaml` | The virtual machine, for [Lima](https://lima-vm.io), with its compilers |
| `terminal/build-in-vm.sh` | Builds inside the virtual machine |

- The virtual machine has Ubuntu 22.04, so the Linux apps need the same glibc as WezTerm's own release.
- The Windows version is built with MinGW instead of Microsoft's compiler. Two of WezTerm's libraries
  need help with that, see the comments in `build-in-vm.sh`. A program built on Linux has no icon and
  no manifest, so `copyWindowsResources` takes them from WezTerm's release. Its DLLs come from there too.
- On Windows, the system's console layer passes `OSC 22` on, as it does with everything it does not know.

macOS draws a window in the style of the SDK its program was built with. With a new SDK, WezTerm's title
bar is transparent, so `scripts/mac-app.ts` marks the program as built with the SDK of WezTerm's own
releases.

To change a patch, edit the source in `~/.cache/oberon-wezterm/src`. All patches are applied there, in the order of
`PATCHES` in `scripts/patched-wezterm.ts`. To change one, start from `git reset --hard`, apply those before it, run `git add -A`, and
apply it. After the edit, run `git add -N .` and write the output of `git diff` to its file. Do this before the next `build:terminal`, which
resets the source. Drop `mouse-pointer.patch` once a WezTerm release supports `OSC 22`.

## Limits

- The macOS and Windows apps are not signed by a registered developer. After a download,
  macOS and Windows warn before opening them. Signing needs an Apple Developer account
  and a Windows certificate.
- There is no app for Alpine and other musl distributions, because WezTerm has no build for them.
- The [folder dialog](welcome-screen.md#the-systems-dialog) for Windows has not been tried on a real system.
- Only the macOS apps have been run on a real system. The Linux apps ran in a virtual machine. On
  Windows, only the terminal was tried, with Wine and without the system's console layer, also for closing the window. Test both on
  a real system before a release.
- On Windows, the system sits between Oberon and WezTerm and may drop images. Oberon then
  draws them with block characters.
- The Linux apps need glibc 2.35 or newer, and OpenSSL 3, Fontconfig and the X11 and Wayland
  client libraries. Desktop systems from 2022 on usually have them.
- The Linux apps have no icon. Linux programs cannot contain one.
