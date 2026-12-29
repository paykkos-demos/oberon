# Standalone apps

`bun run build` turns Oberon into one executable per platform with `bun build --compile`.
It contains Bun, the code, the native libraries, the icons and the welcome video, so
the user installs nothing. It is still a terminal app: start it from a terminal, in the
folder to open, or double-click it on a Mac, which opens the home folder.

| Target | For |
|---|---|
| `macos-arm64`, `macos-x64` | Macs with Apple silicon, Macs with Intel |
| `linux-x64`, `linux-arm64` | Most Linux distributions (glibc) |
| `linux-x64-musl`, `linux-arm64-musl` | Alpine and other musl distributions |
| `windows-x64`, `windows-arm64` | Windows |

Name one or more targets to build only those. Every target can be built on any system.
The first build downloads Bun for each target. The result is
`dist/<target>/oberon` (`oberon.exe` on Windows) and a `licenses` folder.

**Always ship the `licenses` folder with the app.** OpenTUI's library contains FFmpeg,
whose license requires it.

## How it works

`scripts/targets.ts` lists the targets, and `scripts/build.ts` builds them:

- It installs the native packages for all platforms into `node_modules`. The versions
  come from `bun.lock`.
- `@resvg/resvg-js` picks its native package when it runs, which would embed all of
  them. A small plugin replaces that choice with the package for the target.
- `OPENTUI_LIBC` selects between OpenTUI's two Linux packages. The same plugin keeps the
  glibc package out of the musl apps, because Bun embeds it even when it is not used.
- The apps ignore `.env` and `bunfig.toml`. Bun would otherwise load them from the folder
  the user opens, and a `bunfig.toml` can run code.

Embedded files are in a different place than in the source tree. Read them through
`src/shared/asset-paths.ts`, and add new ones to `assets` in `scripts/build.ts` too. Native
code cannot open them: pass it `fileOnDisk(path)` from `src/shared/file-on-disk.ts`.

## Opened from Finder

A double-click runs the app in a new Terminal window, with the user's Terminal settings:
often too short for the welcome screen, and left open after the app ends.
`src/app/finder-window.ts` handles both without changing those settings:

- It only acts when the app is standalone, runs in Terminal in the home folder, and its
  shell is less than ten seconds old. A window the user already works in is left alone.
- It asks Terminal for 45 rows with an escape sequence, if the window has fewer.
- It looks up the window's id at the start. Finished windows keep the name of their old
  terminal device, so looking it up at the end could find the wrong window.
- On exit, a separate `osascript` process waits up to three seconds for the shell to end,
  then closes that window, unless it has other tabs. Terminal itself keeps running.

## Limits

- Only Terminal windows opened by Finder are resized and closed, not those of other
  terminals.

- The macOS and Windows apps are not signed by a registered developer. After a download,
  macOS and Windows warn before opening them. Signing needs an Apple Developer account
  and a Windows certificate.
- On Alpine, `libstdc++` and `libgcc` must be installed.
- **Open Folder** does nothing on Windows.
- Only the macOS apps have been run. Test the others on a real system before a release.
