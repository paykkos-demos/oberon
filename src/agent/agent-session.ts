import { agentServer, useAgentStore } from "./agent-store";
import { askBeforeChanges, type PermissionRule } from "./session-permissions";

export function agentRequest(method: "GET" | "POST" | "DELETE", path: string, body?: object): Promise<unknown> {
  const server = agentServer();
  return server ? server.request(method, path, body) : Promise.reject(new Error("opencode is not connected."));
}

/** The chosen model as opencode wants it. */
export function chosenModel() {
  const key = useAgentStore.getState().modelKey ?? "";
  const slash = key.indexOf("/");
  return { providerID: key.slice(0, slash), id: key.slice(slash + 1) };
}

/** Creates a session that asks before it changes files, and returns its id. */
export async function createSession(root: string): Promise<string> {
  const path = `/api/agent?location[directory]=${encodeURIComponent(root)}`;
  const agents = (await agentRequest("GET", path)) as {
    data: Array<{ id: string; mode: string; permissions: PermissionRule[] }>;
  };
  const agent = agents.data.find(({ mode }) => mode === "primary");
  const created = await agentRequest("POST", "/api/session", {
    location: { directory: root },
    model: chosenModel(),
    agent: agent?.id,
    permissions: askBeforeChanges(agent?.permissions),
  });
  return (created as { data: { id: string } }).data.id;
}

/** Stops the agent and deletes its session. The files stay as they are. */
export async function deleteSession(sessionID: string): Promise<void> {
  await agentRequest("POST", `/api/session/${sessionID}/interrupt`);
  await agentRequest("DELETE", `/api/session/${sessionID}`);
}
