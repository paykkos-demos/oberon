import { useModalStop } from "./modal-focus";
import { TextField, type TextFieldProps } from "./TextField";

/** The text field of a modal. It has the focus at first. */
export function ModalTextField(props: Omit<TextFieldProps, "focused" | "onActivate">) {
  const { ref, focused, focus } = useModalStop("field", { startsFocused: true, fieldId: props.id });
  return (
    <box ref={ref} flexDirection="column" flexShrink={0}>
      <TextField {...props} focused={focused} onActivate={focus} />
    </box>
  );
}
