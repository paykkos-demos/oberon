import { spawn } from "node:child_process";

interface Picker {
  command: string;
  args: string[];
  /** Shown if the command cannot be started. */
  hint: string;
}

/**
 * PowerShell is part of Windows. The invisible owner keeps the dialog in front of the terminal. The script has no double
 * quotes, because Windows passes all arguments as one text.
 */
const WINDOWS_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false",
  "Add-Type -AssemblyName System.Windows.Forms",
  "$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }",
  "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog -Property @{ Description = 'Open Folder' }",
  "if ($dialog.ShowDialog($owner) -ne 'OK') { exit 1 }",
  "[Console]::Write($dialog.SelectedPath)",
].join("; ");

function pickerFor(platform: NodeJS.Platform): Picker {
  switch (platform) {
    case "darwin":
      return {
        command: "osascript",
        args: ["-e", 'POSIX path of (choose folder with prompt "Open Folder")'],
        hint: "osascript could not be started.",
      };
    case "win32":
      return {
        command: "powershell.exe",
        args: ["-NoProfile", "-STA", "-Command", WINDOWS_SCRIPT],
        hint: "PowerShell could not be started.",
      };
    default:
      return {
        command: "zenity",
        args: ["--file-selection", "--directory", "--title", "Open Folder"],
        hint: "Install zenity to choose a folder, or start Oberon in the folder.",
      };
  }
}

/** Shows the system's dialog. Returns null if it is cancelled, and fails if there is no dialog. */
export function pickFolder(platform = process.platform): Promise<string | null> {
  const { command, args, hint } = pickerFor(platform);
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error(hint));
    let child;
    try {
      child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      fail();
      return;
    }

    let output = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      output += chunk;
    });

    child.on("error", fail);
    child.on("close", (code) => {
      const result = output.trim();
      resolve(code === 0 && result.length > 0 ? result : null);
    });
  });
}
