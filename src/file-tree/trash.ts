import { spawn } from "node:child_process";

/**
 * Moves items to the trash. Returns why some of them could not be moved, or null. Do not trust a null: macOS can report success
 * for an item that is still there. Nothing is ever deleted for good.
 */
export type Trash = (paths: readonly string[]) => Promise<string | null>;

interface TrashCommand {
  command: string;
  args: string[];
  /** Gets the paths as JSON. Without it, they are added to the arguments. */
  usesInput: boolean;
  /** Shown if the command cannot be started. */
  hint: string;
}

/** Both scripts write the errors to their output, one in each line, and go on with the next item. */
const MAC_SCRIPT = `
ObjC.import("Foundation");
function run() {
  const input = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
  const paths = JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(input, $.NSUTF8StringEncoding)));
  const errors = [];
  for (const path of paths) {
    const error = $();
    const url = $.NSURL.fileURLWithPathIsDirectory(path, false);
    if (!$.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError(url, null, error)) {
      errors.push(ObjC.unwrap(error.localizedDescription));
    }
  }
  return errors.join("\\n");
}`;

/**
 * Drives without a recycle bin would delete for good. `AllDialogs` lets Windows ask before it does that with an item that is
 * too large. No double quotes, because Windows passes all arguments as one text.
 */
const WINDOWS_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false",
  "Add-Type -AssemblyName Microsoft.VisualBasic",
  "$paths = ConvertFrom-Json ([Console]::In.ReadToEnd())",
  `foreach ($path in $paths) { try {
    $drive = New-Object System.IO.DriveInfo ([System.IO.Path]::GetPathRoot($path))
    if ($drive.DriveType -ne 'Fixed') { throw 'This drive has no Recycle Bin.' }
    if ([System.IO.Directory]::Exists($path)) {
      [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($path, 'AllDialogs', 'SendToRecycleBin')
    } else {
      [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($path, 'AllDialogs', 'SendToRecycleBin')
    }
  } catch { [Console]::WriteLine($_.Exception.Message) } }`,
].join("; ");

/** How many paths fit into the arguments of one command. */
const MAX_ARGUMENTS = 100;

function commandFor(platform: NodeJS.Platform): TrashCommand {
  switch (platform) {
    case "darwin":
      return { command: "osascript", args: ["-l", "JavaScript", "-e", MAC_SCRIPT], usesInput: true, hint: "osascript could not be started." };
    case "win32":
      return {
        command: "powershell.exe",
        args: ["-NoProfile", "-STA", "-Command", WINDOWS_SCRIPT],
        usesInput: true,
        hint: "PowerShell could not be started.",
      };
    default:
      return { command: "gio", args: ["trash", "--"], usesInput: false, hint: "Install gio, which is part of GLib, to use the trash." };
  }
}

/** Only ASCII, so that the code page of Windows does not matter. */
const toJson = (paths: readonly string[]) =>
  JSON.stringify(paths).replace(/[^ -~]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);

function run({ command, args, hint }: TrashCommand, input: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    let errors = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8");
      stream.on("data", (chunk: string) => {
        errors += chunk;
      });
    }
    // A command that ends early does not read its input.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
    child.on("error", () => resolve(hint));
    child.on("close", (code) => {
      const first = errors.trim().split("\n")[0].trim();
      resolve(first !== "" ? first : code === 0 ? null : `${command} failed.`);
    });
  });
}

/** The trash of the system. */
export async function systemTrash(paths: readonly string[], platform = process.platform): Promise<string | null> {
  const command = commandFor(platform);
  if (command.usesInput) return run(command, toJson(paths));
  let problem: string | null = null;
  for (let i = 0; i < paths.length; i += MAX_ARGUMENTS) {
    const args = [...command.args, ...paths.slice(i, i + MAX_ARGUMENTS)];
    const result = await run({ ...command, args }, "");
    problem ??= result;
  }
  return problem;
}

/** What the system calls its trash. */
export const trashName = (platform: NodeJS.Platform = process.platform) => (platform === "win32" ? "Recycle Bin" : "Trash");

// Only `src/index.tsx` sets the one of the system, so tests never put anything there.
let trash: Trash = () => Promise.resolve("The trash is not available.");

export function setTrash(next: Trash): void {
  trash = next;
}

export const moveToTrash: Trash = (paths) => trash(paths);
