import {
  createClipboard,
  createHostClipboard,
  createRendererClipboardAdapter,
  decodePasteBytes,
  type RendererClipboardBoundary,
} from "@opentui/core";
import { useErrorStore } from "./error-store";

export interface Clipboard {
  /** Fails if the clipboard cannot be read. Without any text in it, the result is empty. */
  read: () => Promise<string>;
  write: (text: string) => Promise<void>;
  close: () => Promise<void>;
}

/** Keeps the text inside Oberon. Tests use it, so that they never touch the clipboard of the system. */
export function memoryClipboard(): Clipboard {
  let copied = "";
  return {
    read: () => Promise.resolve(copied),
    write: (text) => {
      copied = text;
      return Promise.resolve();
    },
    close: () => Promise.resolve(),
  };
}

/** The clipboard of the system. Over SSH, that is the one of the terminal, which can only be written. */
export function systemClipboard(renderer: RendererClipboardBoundary): Clipboard {
  const terminal = createRendererClipboardAdapter(renderer);
  const system = createClipboard({ host: createHostClipboard(), terminal });
  /** Stands in for a clipboard that cannot be read. */
  let copied = "";
  return {
    read: async () => {
      if (terminal.remote) return copied;
      const result = await system.read({ preferredTypes: ["text/plain"] });
      if (result.status === "read") return decodePasteBytes(result.representation.bytes);
      if (result.status === "empty") return "";
      if (result.status === "unsupported") return copied;
      throw new Error(result.status);
    },
    write: async (text) => {
      copied = text;
      const { host, terminal } = await system.writeText(text, { destination: "best-available" });
      if (host.status !== "written" && terminal.status !== "attempted") throw new Error(host.status);
    },
    close: () => system.dispose(),
  };
}

const showError = (text: string) => useErrorStore.getState().showError({ label: "Clipboard", text });

let clipboard = memoryClipboard();

export function setClipboard(next: Clipboard): void {
  clipboard = next;
}

export const closeClipboard = () => clipboard.close();

export async function readClipboard(): Promise<string> {
  try {
    return await clipboard.read();
  } catch {
    showError("The clipboard could not be read.");
    return "";
  }
}

export async function writeClipboard(text: string): Promise<void> {
  try {
    await clipboard.write(text);
  } catch {
    showError("The text could not be copied to the clipboard.");
  }
}
