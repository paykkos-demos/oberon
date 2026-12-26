/**
 * The OS's native folder picker.
 *
 * ## What it is
 *
 * A terminal app has no window system of its own, so the picker is the OS's
 * own. On macOS it is the system folder dialog driven through AppleScript
 * (`choose folder`) — the same native dialog the rest of the system presents.
 * On Linux it is `zenity`'s directory picker, when that is installed. Either
 * way, the dialog is a native window owned by the OS, not by the terminal, and
 * it runs while Oberon's UI keeps painting behind it.
 *
 * ## The contract
 *
 * `pickFolder()` resolves to the chosen folder's path, or `null` when the user
 * cancels, the picker fails to start, or no picker is known for the platform.
 * The path is returned as the picker gave it — absolute, the way the OS hands
 * it over — and the caller decides what to do with it.
 */
import { spawn } from "node:child_process";

/**
 * Run a picker command and resolve to its trimmed output, or `null` when it
 * produced nothing useful: a non-zero exit (the user cancelled, or the command
 * failed), a binary that cannot be started, or empty output.
 */
function runPicker(command: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      resolve(null);
      return;
    }

    let output = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });

    // A picker that cannot be started resolves to null rather than throwing, so
    // a missing binary degrades to "the menu item did nothing" instead of
    // crashing the app.
    child.on("error", () => resolve(null));
    child.on("close", (code) => {
      const result = output.trim();
      resolve(code === 0 && result.length > 0 ? result : null);
    });
  });
}

/**
 * macOS: the system folder dialog, driven through AppleScript. `choose folder`
 * presents the native picker; `POSIX path of` hands back the selection as a
 * POSIX path rather than the alias text AppleScript would otherwise print.
 * Clicking Cancel raises AppleScript error -128, which surfaces as a non-zero
 * exit and an empty stdout — a `null`, like any other cancellation.
 */
function pickFolderMacOs(): Promise<string | null> {
  return runPicker("osascript", [
    "-e",
    'POSIX path of (choose folder with prompt "Open Folder")',
  ]);
}

/**
 * Linux: zenity's file-selection dialog, restricted to directories. Zenity
 * prints the chosen path on stdout when the user confirms, and exits non-zero
 * when they cancel, so the same contract holds.
 */
function pickFolderLinux(): Promise<string | null> {
  return runPicker("zenity", [
    "--file-selection",
    "--directory",
    "--title",
    "Open Folder",
  ]);
}

/**
 * Open the OS's native folder picker and resolve to the chosen folder's path,
 * or `null` when the user cancels or no picker is known for the platform.
 *
 * The picker is a child process, so the call is async: the terminal keeps
 * painting while the dialog is up, and the result arrives when the user
 * confirms or cancels.
 */
export function pickFolder(): Promise<string | null> {
  switch (process.platform) {
    case "darwin":
      return pickFolderMacOs();
    case "linux":
      return pickFolderLinux();
    default:
      // No picker is known for this platform.
      return Promise.resolve(null);
  }
}