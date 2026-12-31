import type { QuestionField } from "./question";

interface Part {
  sessionID: string;
  assistantMessageID: string;
}

interface TextPart extends Part {
  ordinal: number;
}

interface Problem {
  error: { message: string };
}

interface AgentEvents {
  "session.execution.started": { sessionID: string };
  "session.execution.succeeded": { sessionID: string };
  "session.execution.failed": { sessionID: string } & Problem;
  "session.execution.interrupted": { sessionID: string };
  "session.text.delta": TextPart & { delta: string };
  "session.text.ended": TextPart & { text: string };
  "session.reasoning.delta": TextPart & { delta: string };
  "session.reasoning.ended": TextPart & { text: string };
  "session.tool.input.started": Part & { id: string; name: string };
  "session.tool.called": Part & { id: string; input: Record<string, unknown> };
  "session.tool.success": Part & { id: string };
  "session.tool.failed": Part & { id: string } & Problem;
  "session.retry.scheduled": Part & { attempt: number } & Problem;
  "permission.asked": {
    id: string;
    sessionID: string;
    action: string;
    resources: string[];
    metadata?: { files?: Array<{ patch?: string }> };
  };
  "permission.replied": { requestID: string; reply: Decision };
  "form.created": { form: { id: string; sessionID: string; fields: QuestionField[] } };
  "form.replied": { id: string };
  "form.cancelled": { id: string };
}

export type Decision = "once" | "always" | "reject";

/** The events of opencode that Oberon uses. It sends many more, which are ignored. */
export type AgentEvent = { [Type in keyof AgentEvents]: { type: Type; data: AgentEvents[Type] } }[keyof AgentEvents];
