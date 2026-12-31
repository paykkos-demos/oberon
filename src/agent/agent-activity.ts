import type { AgentConnection } from "./agent-store";
import type { Conversation } from "./conversation-store";
import { isWaitingForUser } from "./open-requests";

/** What the agent is doing, for someone who does not see the conversation. Null if there is nothing to tell. */
export type AgentActivity = "working" | "asking" | "failed" | "finished" | null;

export function agentActivity(
  { items, isRunning, isFinished }: Pick<Conversation, "items" | "isRunning" | "isFinished">,
  { error }: Pick<AgentConnection, "error">,
): AgentActivity {
  if (error !== null) return "failed";
  if (items.some(isWaitingForUser)) return "asking";
  if (isRunning) return "working";
  const last = items.at(-1);
  if (last?.kind === "note" && last.isError) return "failed";
  return isFinished ? "finished" : null;
}
