import path from "node:path";
import { Modal } from "../shared/Modal";
import { TextField } from "../shared/TextField";
import { palette } from "../shared/theme";
import type { NameState } from "./name-store";

const LABEL_WIDTH = 8;

/** A path as the modals show it, starting at the open folder. */
export const pathInRoot = (root: string, file: string) => `.${path.sep}${path.relative(root, file)}`;

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <box flexDirection="row" flexShrink={0}>
      <text fg={palette.textDim} width={LABEL_WIDTH} flexShrink={0} selectable={false}>
        {label}
      </text>
      <text fg={palette.text} wrapMode="char" flexGrow={1} flexShrink={1} flexBasis={0} selectable={false}>
        {text}
      </text>
    </box>
  );
}

interface NameModalProps {
  label: string;
  /** What the name is for, as pairs of a label and a text. */
  details: readonly (readonly [label: string, text: string])[];
  fieldId: string;
  fieldLabel: string;
  state: Omit<NameState<unknown>, "ask" | "target">;
  /** What is wrong with the name, if the user should see it. */
  problem: string | null;
  /** How many characters of the name to select at first. */
  initialSelection?: number;
  confirm: { label: string; disabled: boolean; onActivate: () => void };
}

/** Asks for the name of a file or folder. */
export function NameModal({ label, details, fieldId, fieldLabel, state, problem, initialSelection, confirm }: NameModalProps) {
  return (
    <Modal label={label} fieldId={fieldId} buttons={[confirm, { label: "Abort", onActivate: state.close }]}>
      <box flexDirection="column" flexShrink={1} minHeight={0} overflow="hidden">
        {details.map(([name, text]) => (
          <Detail key={name} label={name} text={text} />
        ))}
      </box>
      <box flexDirection="column" flexShrink={0}>
        <TextField
          id={fieldId}
          name={fieldId}
          label={fieldLabel}
          value={state.name}
          focused
          restored={state.restored}
          onEdit={state.setName}
          onHistoryStep={state.stepHistory}
          onRestored={state.clearRestored}
          initialSelection={initialSelection}
        />
        <text fg={palette.gitDeleted} wrapMode="word" minHeight={1} selectable={false}>
          {state.error ?? problem ?? ""}
        </text>
      </box>
    </Modal>
  );
}
