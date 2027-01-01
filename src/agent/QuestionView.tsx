import { palette } from "../shared/theme";
import { ChoiceRow } from "./ChoiceRow";
import type { QuestionItem } from "./output-items";
import { answerField, takesText, toggleOption, type Question } from "./question";

interface QuestionViewProps {
  item: QuestionItem;
  onUpdate: (update: (question: Question) => Question) => void;
  onDismiss: () => void;
}

function givenAnswers({ fields, answer }: Question): string[] {
  return fields
    .filter(({ key }) => key in answer)
    .map((field) => {
      const values = [answer[field.key]].flat().map((value) => {
        if (typeof value === "boolean") return value ? "Yes" : "No";
        return field.options?.find((option) => option.value === value)?.label ?? String(value);
      });
      return `${field.description ?? field.title ?? field.key} ${values.join(", ")}`;
    });
}

/** The fields of a form, one after the other. */
export function QuestionView({ item, onUpdate, onDismiss }: QuestionViewProps) {
  const { question, status } = item;
  const { fields, index, checked } = question;
  const field = status === "open" ? fields[index] : undefined;
  const choose = (value?: string | boolean | string[]) => onUpdate((current) => answerField(current, value));

  return (
    <box flexDirection="column" flexShrink={0}>
      {givenAnswers(question).map((line, place) => (
        <text key={place} fg={palette.textDim} wrapMode="word" flexShrink={0}>
          {line}
        </text>
      ))}
      {status === "closed" && <text fg={palette.muted} flexShrink={0}>Not answered.</text>}
      {field && (
        <>
          <text fg={palette.highlight} wrapMode="word" flexShrink={0}>
            {field.description ?? field.title ?? field.key}
          </text>
          {field.type === "external" && <text fg={palette.accent} wrapMode="char" flexShrink={0}>{field.url}</text>}
          {field.options?.map(({ value, label, description }) => (
            <ChoiceRow
              key={value}
              mark={field.type !== "multiselect" ? undefined : checked.includes(value) ? "[x]" : "[ ]"}
              label={label}
              description={description}
              onChoose={() =>
                field.type === "multiselect" ? onUpdate((current) => toggleOption(current, value)) : choose(value)
              }
            />
          ))}
          {field.type === "boolean" && (
            <>
              <ChoiceRow label="Yes" onChoose={() => choose(true)} />
              <ChoiceRow label="No" onChoose={() => choose(false)} />
            </>
          )}
          {field.type === "multiselect" && <ChoiceRow label="Continue" onChoose={() => choose(checked)} />}
          {field.type === "external" && <ChoiceRow label="Continue" onChoose={() => choose()} />}
          {!field.required && fields.length > 1 && field.type !== "external" && (
            <ChoiceRow label="Skip" onChoose={() => choose()} />
          )}
          <ChoiceRow label="Dismiss" onChoose={onDismiss} />
          {takesText(question) && (
            <text fg={palette.muted} wrapMode="word" flexShrink={0}>
              {field.type === "number" || field.type === "integer"
                ? "Type a number into the input."
                : "You can type your own answer into the input."}
            </text>
          )}
        </>
      )}
    </box>
  );
}
