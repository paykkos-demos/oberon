import { spawn } from "node:child_process";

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

    child.on("error", () => resolve(null));
    child.on("close", (code) => {
      const result = output.trim();
      resolve(code === 0 && result.length > 0 ? result : null);
    });
  });
}

function pickFolderMacOs(): Promise<string | null> {
  return runPicker("osascript", [
    "-e",
    'POSIX path of (choose folder with prompt "Open Folder")',
  ]);
}

function pickFolderLinux(): Promise<string | null> {
  return runPicker("zenity", [
    "--file-selection",
    "--directory",
    "--title",
    "Open Folder",
  ]);
}

export function pickFolder(): Promise<string | null> {
  switch (process.platform) {
    case "darwin":
      return pickFolderMacOs();
    case "linux":
      return pickFolderLinux();
    default:
      return Promise.resolve(null);
  }
}
