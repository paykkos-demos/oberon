# Standalone apps

`bun run build` compiles Oberon into one executable per platform with
`bun build --compile`, and puts the terminal [WezTerm](https://github.com/wezterm/wezterm)
next to it. The user installs nothing: a double-click opens Oberon in its own window.

| Target | For |
|---|---|
| `macos-arm64`, `macos-x64` | Macs with Apple silicon, Macs with Intel |
| `linux-x64`, `linux-arm64` | Most Linux distributions (glibc) |
| `linux-x64-musl`, `linux-arm64-musl` | Alpine and other musl distributions |
| `windows-x64`, `windows-arm64` | Windows |

Name one or more targets to build only those. The first build downloads Bun and WezTerm.
Every target can be built on any system, but only a Mac can sign the macOS apps, and Macs
with Apple silicon do not open unsigned ones.

| Result | Double-click | Runs in the current terminal |
|---|---|---|
| `dist/macos-*` | `Oberon.app` | `Oberon.app/Contents/MacOS/oberon` |
| `dist/linux-*` | `oberon` | `oberon` |
| `dist/windows-*` | `Oberon.exe` | `bin\oberon.exe` |
| `dist/linux-*-musl` | | `oberon` |

WezTerm has no build for Alpine, so the musl apps need a terminal. Windows on ARM uses the
x64 WezTerm, which Windows emulates. A double-click opens the home folder.

**Always ship the `licenses` folder with the app.** OpenTUI's library contains FFmpeg,
whose license requires it, and so do WezTerm, its fonts and TypeScript. In `Oberon.app` it is in
`Contents/Resources`.

## How it works

`scripts/targets.ts` lists the targets, and `scripts/build.ts` builds them:

- It installs the native packages for macOS, Linux and Windows into `node_modules`. The versions
  come from `bun.lock`.
- `@resvg/resvg-js` picks its native package when it runs, which would embed all of
  them. A small plugin replaces that choice with the package for the target.
- `OPENTUI_LIBC` selects between OpenTUI's two Linux packages. The same plugin keeps the
  glibc package out of the musl apps, because Bun embeds it even when it is not used.
- The apps ignore `.env` and `bunfig.toml`. Bun would otherwise load them from the folder
  the user opens, and a `bunfig.toml` can run code.

### Leaving out what Oberon does not use

`scripts/unused-parts.ts` lists what the build leaves out:

- `trim` in `scripts/build.ts` removes Bun's command line, and `unusedBunFeatures` names
  more parts of Bun to remove. Using one of them, for example `Bun.Image` or `WebAssembly`,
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
- On macOS, WezTerm does not report Ctrl and Cmd on their own, but Oberon needs them for
  [links and clicks](architecture.md#cmd-and-ctrl). The `update-status` handler runs whenever a modifier key
  changes, and sends Oberon the key codes for pressing and releasing them. Cmd+W is sent as a key code too.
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
the server. One Linux version works with glibc and musl.

## The icon

The icon shows Uranus' moon Oberon, from the same Blender scene as the welcome screen.
`assets/icon/icon.svg` adds the background and the stars. `scripts/icon.ts` draws every
size, `scripts/mac-app.ts` adds them to `Oberon.app`, and `scripts/windows-app.ts` puts the
icon and the name into `Oberon.exe`.

To render the moon again, run:

```bash
blender -b --factory-startup blender/oberon_uranus_v3.blend -P assets/icon/render-moon.py
```

## Limits

- The macOS and Windows apps are not signed by a registered developer. After a download,
  macOS and Windows warn before opening them. Signing needs an Apple Developer account
  and a Windows certificate.
- On Alpine, `libstdc++` and `libgcc` must be installed.
- **Open Folder** does nothing on Windows.
- Only the macOS apps have been run. Test the others on a real system before a release.
- On Windows, the system sits between Oberon and WezTerm and may drop images. Oberon then
  draws them with block characters.
- The Linux apps need glibc 2.35 or newer, and OpenSSL 3, Fontconfig and the X11 and Wayland
  client libraries. Desktop systems from 2022 on usually have them.
- The Linux apps have no icon. Linux programs cannot contain one.
