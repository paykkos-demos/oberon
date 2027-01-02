import path from "node:path";
import { Modal } from "../shared/Modal";
import { ModalTextField } from "../shared/ModalTextField";
import { palette } from "../shared/theme";
import { DetailRow } from "./DetailRow";
import type { NameState } from "./name-store";

const LABEL_WIDTH = 8;

/** A path as the modals show it, starting at the open folder. */
export const pathInRoot = (root: string, file: string) => `.${path.sep}${path.relative(root, file)}`;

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
    <Modal label={label} buttons={[{ ...confirm, isDefault: true }, { label: "Abort", isCancel: true, onActivate: state.close }]}>
      <box flexDirection="column" flexShrink={1} minHeight={0} overflow="hidden">
        {details.map(([name, text]) => (
          <DetailRow key={name} label={name} text={text} labelWidth={LABEL_WIDTH} />
        ))}
      </box>
      <box flexDirection="column" flexShrink={0}>
        <ModalTextField
          id={fieldId}
          name={fieldId}
          label={fieldLabel}
          value={state.name}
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
