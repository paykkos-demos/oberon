import type { OutputItem, PermissionItem, QuestionItem } from "./output-items";
import { takesText } from "./question";

/** The permission that the agent waits for. */
export function openPermission(items: OutputItem[]): PermissionItem | undefined {
  return items.find((item) => item.kind === "permission" && item.decision === null) as PermissionItem | undefined;
}

/** The open question that can be answered by typing. */
export function typedQuestion(items: OutputItem[]): QuestionItem | undefined {
  return items.find((item) => item.kind === "question" && item.status === "open" && takesText(item.question)) as
    | QuestionItem
    | undefined;
}
