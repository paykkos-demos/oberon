import type { AgentEvent, Decision } from "./agent-events";
import { startQuestion, type Question } from "./question";

export type OutputItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "text" | "thoughts"; id: string; text: string; isDone: boolean }
  | { kind: "tool"; id: string; name: string; detail: string; status: "running" | "done" | "failed"; error: string }
  | PermissionItem
  | QuestionItem
  | { kind: "note"; id: string; text: string; isError: boolean };

export interface PermissionItem {
  kind: "permission";
  id: string;
  sessionID: string;
  action: string;
  resources: string[];
  patch: string;
  /** "closed" if the agent no longer waits for a decision. */
  decision: Decision | "closed" | null;
}

export interface QuestionItem {
  kind: "question";
  id: string;
  sessionID: string;
  question: Question;
  status: "open" | "answered" | "closed";
}

const DETAIL_KEYS = ["command", "filePath", "path", "pattern", "query", "url", "description"];

/** The most telling part of what a tool was called with, in one line. */
function toolDetail(input: Record<string, unknown>): string {
  const values = [...DETAIL_KEYS.map((key) => input[key]), ...Object.values(input)];
  const text = values.find((value) => typeof value === "string" && value !== "");
  return typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
}

type Change<Item> = (item: Item) => Partial<Item>;

function change<Kind extends OutputItem["kind"]>(
  items: OutputItem[],
  kind: Kind,
  id: string,
  update: Change<Extract<OutputItem, { kind: Kind }>>,
): OutputItem[] {
  return items.map((item) =>
    item.kind === kind && item.id === id
      ? { ...item, ...update(item as Extract<OutputItem, { kind: Kind }>) }
      : item,
  );
}

function write(items: OutputItem[], kind: "text" | "thoughts", id: string, update: (text: string) => string, isDone: boolean) {
  if (items.some((item) => item.id === id)) {
    return change(items, kind, id, ({ text }) => ({ text: update(text), isDone }));
  }
  return [...items, { kind, id, text: update(""), isDone }];
}

export const addNote = (items: OutputItem[], text: string, isError: boolean): OutputItem[] => [
  ...items,
  { kind: "note", id: crypto.randomUUID(), text, isError },
];

/** Closes everything that is still in progress, once the agent has stopped. */
export function settle(items: OutputItem[]): OutputItem[] {
  return items.map((item) => {
    if (item.kind === "text" || item.kind === "thoughts") return item.isDone ? item : { ...item, isDone: true };
    if (item.kind === "tool" && item.status === "running") return { ...item, status: "failed" };
    if (item.kind === "permission" && item.decision === null) return { ...item, decision: "closed" };
    if (item.kind === "question" && item.status === "open") return { ...item, status: "closed" };
    return item;
  });
}

/** The output after an event of the session. */
export function applyEvent(items: OutputItem[], { type, data }: AgentEvent): OutputItem[] {
  switch (type) {
    case "session.text.delta":
      return write(items, "text", `${data.assistantMessageID} text ${data.ordinal}`, (text) => text + data.delta, false);
    case "session.text.ended":
      return write(items, "text", `${data.assistantMessageID} text ${data.ordinal}`, () => data.text, true);
    case "session.reasoning.delta":
      return write(items, "thoughts", `${data.assistantMessageID} thoughts ${data.ordinal}`, (text) => text + data.delta, false);
    case "session.reasoning.ended":
      return write(items, "thoughts", `${data.assistantMessageID} thoughts ${data.ordinal}`, () => data.text, true);
    case "session.tool.input.started":
      // Its form is shown instead.
      if (data.name === "question") return items;
      return [...items, { kind: "tool", id: data.id, name: data.name, detail: "", status: "running", error: "" }];
    case "session.tool.called":
      return change(items, "tool", data.id, () => ({ detail: toolDetail(data.input) }));
    case "session.tool.success":
      return change(items, "tool", data.id, () => ({ status: "done" }));
    case "session.tool.failed":
      return change(items, "tool", data.id, () => ({ status: "failed", error: data.error.message }));
    case "session.retry.scheduled":
      return addNote(items, `${data.error.message} Trying again…`, true);
    case "session.execution.failed":
      return addNote(settle(items), data.error.message, true);
    case "session.execution.interrupted":
      return addNote(settle(items), "Stopped.", false);
    case "session.execution.succeeded":
      return settle(items);
    case "permission.asked": {
      const { id, sessionID, action, resources, metadata } = data;
      const patch = (metadata?.files ?? []).map((file) => file.patch ?? "").join("\n");
      return [...items, { kind: "permission", id, sessionID, action, resources, patch, decision: null }];
    }
    case "permission.replied":
      return change(items, "permission", data.requestID, () => ({ decision: data.reply }));
    case "form.created": {
      const { id, sessionID, fields } = data.form;
      return [...items, { kind: "question", id, sessionID, question: startQuestion(fields), status: "open" }];
    }
    case "form.replied":
      return change(items, "question", data.id, () => ({ status: "answered" }));
    case "form.cancelled":
      return change(items, "question", data.id, () => ({ status: "closed" }));
    default:
      return items;
  }
}
