import { create } from "zustand";
import type { AgentEvent } from "./agent-events";
import { loadModels, type AgentModel } from "./load-models";
import { startOpencode, type OpencodeServer } from "./opencode-server";

export interface AgentConnection {
  status: "disconnected" | "connecting" | "connected";
  /** The folder of the last attempt, or null before the first one. */
  root: string | null;
  /** Why the last attempt failed, or the connection ended. */
  error: string | null;
  models: AgentModel[];
  /** The chosen model. */
  modelKey: string | null;
}

export interface AgentStore extends AgentConnection {
  /** Starts opencode for a folder. An earlier connection is closed first. */
  connect: (root: string) => Promise<void>;
  selectModel: (key: string) => void;
}

export const NO_CONNECTION: AgentConnection = {
  status: "disconnected",
  root: null,
  error: null,
  models: [],
  modelKey: null,
};

/** Ends the current server, or the attempt to start it. */
let current = new AbortController();
let connectedServer: OpencodeServer | null = null;
let onEvent: (event: AgentEvent) => void = () => {};

/** The server to talk to, or null without a connection. */
export const agentServer = () => connectedServer;

/** Sets what happens with the events of the server. */
export function setEventListener(listener: typeof onEvent): void {
  onEvent = listener;
}

export const useAgentStore = create<AgentStore>((set, get) => ({
  ...NO_CONNECTION,

  connect: async (root) => {
    current.abort();
    const attempt = new AbortController();
    current = attempt;
    connectedServer = null;
    const fail = (error: string) => {
      if (current !== attempt) return;
      attempt.abort();
      connectedServer = null;
      set({ status: "disconnected", error, models: [] });
    };

    set({ status: "connecting", root, error: null, models: [] });
    try {
      const server = await startOpencode(root, attempt.signal);
      await server.subscribe(
        (event) => {
          if (current === attempt) onEvent(event);
        },
        () => fail("opencode has stopped."),
      );
      const { models, defaultKey } = await loadModels(server, root);
      if (current !== attempt) return;
      connectedServer = server;
      const wanted = [get().modelKey, defaultKey].find((key) => models.some((model) => model.key === key));
      set({ status: "connected", models, modelKey: wanted ?? models[0]?.key ?? null });
      void server.exited.then(() => fail("opencode has stopped."));
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  },

  selectModel: (modelKey) => set({ modelKey }),
}));

export function disconnectAgent(): void {
  current.abort();
  current = new AbortController();
  connectedServer = null;
  useAgentStore.setState(NO_CONNECTION);
}
