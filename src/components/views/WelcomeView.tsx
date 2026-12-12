import { Button } from "../ui-elements/Button";
import { palette } from "../../theme";

export interface WelcomeViewProps {
  /** Called when the user activates the Continue button (Enter/Space/click). */
  onContinue: () => void;
}

/**
 * The landing view: a centered, rounded panel with the ASCII headline and a
 * "Continue" button.
 *
 * Keyboard activation is handled by the parent (`App`), which owns the global
 * `useKeyboard` handler and decides what each key means. This component is
 * purely presentational: it renders the panel and forwards the button's
 * activation to the `onContinue` callback.
 */
export function WelcomeView({ onContinue }: WelcomeViewProps) {
  return (
    <box
      width="100%"
      height="100%"
      alignItems="center"
      justifyContent="center"
      backgroundColor={palette.background}
    >
      <box
        border
        borderStyle="rounded"
        borderColor={palette.accent}
        title=" oberon "
        titleColor={palette.accent}
        titleAlignment="center"
        backgroundColor={palette.panel}
        flexDirection="column"
        alignItems="center"
        gap={1}
        paddingX={3}
        paddingY={1}
      >
        <ascii-font text="Hello, World!" font="grid" color={palette.accent} />
        <Button label="Continue" onActivate={onContinue} focused={true} />
        <text fg={palette.muted} textAlign="center">
          press q or Ctrl+C to quit
        </text>
      </box>
    </box>
  );
}