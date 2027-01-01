const WINDOWS_DEVICE = /^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[1-9¹²³])\s*(\.|$)/i;

/** Why a file or folder cannot have a name, or null. Everything else is left to the file system. */
export function nameProblem(name: string, platform: NodeJS.Platform = process.platform): string | null {
  const isWindows = platform === "win32";
  if (name.trim() === "") return "Enter a name.";
  if (name === "." || name === "..") return `"${name}" is not a name.`;
  if (name.includes("/") || (isWindows && name.includes("\\"))) return "A name cannot contain slashes.";
  if (name.includes("\0")) return "A name cannot contain this character.";
  if (!isWindows) return null;
  if (/[<>:"|?*]/.test(name) || [...name].some((char) => char < " ")) return 'On Windows, a name cannot contain < > : " | ? *';
  if (/[ .]$/.test(name)) return "On Windows, a name cannot end with a space or a dot.";
  if (WINDOWS_DEVICE.test(name)) return "Windows keeps this name for itself.";
  return null;
}
