import type { AgentEvent } from "./agent-events";
import { findOpencode, programFolders } from "./find-opencode";

const START_TIMEOUT_MS = 15_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ERROR_LENGTH = 200;

export interface OpencodeServer {
  /** Asks the server's API. The answer is null if the server sends none. */
  request: (method: "GET" | "POST" | "DELETE", path: string, body?: object) => Promise<unknown>;
  /** Resolves when the server has started to report its events. */
  subscribe: (onEvent: (event: AgentEvent) => void, onEnd: () => void) => Promise<void>;
  /** Resolves when the server has ended, for whatever reason. */
  exited: Promise<unknown>;
}

/** Calls back for each line, and reads until the end, so that the program never waits for a full pipe. */
async function readLines(stream: ReadableStream<Uint8Array>, onLine: (line: string) => void): Promise<void> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of stream) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    lines.forEach(onLine);
  }
  if (rest !== "") onLine(rest);
}

/** A text in a JSON object, or null if there is none. */
function readKey(json: string, key: string): string | null {
  try {
    const value = (JSON.parse(json) as Record<string, unknown>)[key];
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

const problemIn = (answer: string) => readKey(answer, "message");

/**
 * Starts a server that belongs to Oberon alone. It ends when `signal` aborts. With `--stdio` it also ends
 * when its input closes, so it does not even outlive a crash.
 */
export async function startOpencode(root: string, signal: AbortSignal): Promise<OpencodeServer> {
  const program = findOpencode();
  if (program === null) throw new Error("opencode was not found. Is it installed?");

  // Without the password, every program on this computer could use the server.
  const password = crypto.randomUUID();
  const child = Bun.spawn([program, "serve", "--stdio", "--hostname", "127.0.0.1", "--port", "0"], {
    cwd: root,
    env: { ...process.env, PATH: programFolders(), OPENCODE_SERVER_PASSWORD: password },
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  });
  const stop = () => child.kill();
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();

  let lastError = "";
  const errors = readLines(child.stderr, (line) => {
    if (line.trim() !== "") lastError = line.trim().slice(0, MAX_ERROR_LENGTH);
  });
  let timer: Timer | undefined;
  try {
    const url = await new Promise<string>((resolve, reject) => {
      void readLines(child.stdout, (line) => {
        const found = readKey(line, "url");
        if (found !== null) resolve(found);
      });
      void Promise.all([child.exited, errors]).then(() =>
        reject(new Error(lastError === "" ? "opencode ended right after its start." : `opencode ended: ${lastError}`)),
      );
      timer = setTimeout(() => reject(new Error("opencode did not start in time.")), START_TIMEOUT_MS);
    });

    const headers = { authorization: `Basic ${btoa(`opencode:${password}`)}` };
    return {
      exited: child.exited,
      request: async (method, path, body) => {
        const response = await fetch(url + path, {
          method,
          headers: { ...headers, "content-type": "application/json" },
          body: body && JSON.stringify(body),
          signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
        });
        const text = await response.text();
        if (!response.ok) throw new Error(problemIn(text) ?? `opencode answered with an error (${response.status}).`);
        return text === "" ? null : (JSON.parse(text) as unknown);
      },
      subscribe: async (onEvent, onEnd) => {
        const response = await fetch(`${url}/api/event`, { headers, signal });
        if (!response.ok || !response.body) throw new Error("opencode does not report its events.");
        readLines(response.body, (line) => {
          if (line.startsWith("data:")) onEvent(JSON.parse(line.slice("data:".length)) as AgentEvent);
        }).then(onEnd, onEnd);
      },
    };
  } catch (error) {
    stop();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
