import { memo } from "react";
import { palette } from "../shared/theme";
import { AnswerText } from "./AnswerText";
import { useConversationStore } from "./conversation-store";
import type { OutputItem } from "./output-items";
import { PermissionView } from "./PermissionView";
import { QuestionView } from "./QuestionView";
import { Thoughts } from "./Thoughts";

const TOOL_MARKS = {
  running: { mark: "…", color: palette.accent },
  done: { mark: "✓", color: palette.gitAdded },
  failed: { mark: "✗", color: palette.gitDeleted },
};

/** One part of the output. Only entries that changed are drawn again. */
export const OutputEntry = memo(function OutputEntry({ item }: { item: OutputItem }) {
  const { updateQuestion, dismissQuestion } = useConversationStore.getState();

  switch (item.kind) {
    case "user":
      return (
        <box flexShrink={0} paddingX={1} backgroundColor={palette.field}>
          <text fg={palette.text} wrapMode="word" flexShrink={0}>
            {item.text}
          </text>
        </box>
      );
    case "text":
      return <AnswerText id={item.id} text={item.text.trim()} language="markdown" />;
    case "thoughts":
      return <Thoughts text={item.text} isDone={item.isDone} />;
    case "tool": {
      const { mark, color } = TOOL_MARKS[item.status];
      return (
        <box flexDirection="row" flexShrink={0} gap={1}>
          <text fg={color} flexShrink={0}>
            {mark}
          </text>
          <text fg={palette.textDim} wrapMode="word" flexGrow={1} flexShrink={1} flexBasis={0}>
            {[`${item.name} ${item.detail}`.trim(), item.error].filter((line) => line !== "").join("\n")}
          </text>
        </box>
      );
    }
    case "permission":
      return <PermissionView item={item} />;
    case "question":
      return (
        <QuestionView
          item={item}
          onUpdate={(update) => updateQuestion(item.id, update)}
          onDismiss={() => dismissQuestion(item.id)}
        />
      );
    case "note":
      return (
        <text fg={item.isError ? palette.gitDeleted : palette.muted} wrapMode="word" flexShrink={0}>
          {item.text}
        </text>
      );
  }
});
