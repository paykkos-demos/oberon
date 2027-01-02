import { Button, type ButtonProps } from "./Button";
import { useModalStop } from "./modal-focus";

export interface ModalButtonProps extends ButtonProps {
  /** Preselected, and what Enter presses from a text field or a list. Never one that loses something for good. */
  isDefault?: boolean;
  /** What Escape presses. */
  isCancel?: boolean;
}

/** A button of a modal, which the keyboard can reach. */
export function ModalButton({ name, isDefault, isCancel, ...button }: ModalButtonProps & { name: string }) {
  const { ref, focused } = useModalStop(name, { disabled: button.disabled ?? false, isDefault, isCancel, press: button.onActivate });
  return (
    <box ref={ref} flexShrink={0}>
      <Button {...button} focused={focused} />
    </box>
  );
}
