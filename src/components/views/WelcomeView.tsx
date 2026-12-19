import { Button } from "../ui-elements/Button";
import { FramePlayer } from "../ui-elements/FramePlayer";
import { palette } from "../../theme";

/**
 * The video panel's size, in terminal cells.
 *
 * The source is 256×192 — a 4:3 frame. Terminal cells are not square: they are
 * roughly twice as tall as they are wide (a ~1:2 width:height ratio). To show a
 * 4:3 frame without stretching it, the panel must therefore be twice as wide
 * (in cells) as a 1:1 frame would be — an 8:3 ratio of columns to rows. 64×24
 * cells is exactly 8:3, so the frame fills the panel with no letterboxing on a
 * typical terminal.
 */
const VIDEO_WIDTH = 64;
const VIDEO_HEIGHT = 24;

export interface WelcomeViewProps {
  /** Called when the user activates the Continue button (Enter/Space/click). */
  onContinue: () => void;
}

/**
 * The landing view: a centered, rounded panel that plays the welcome video on an
 * endless loop, an "oberon" headline, and a "Continue" button.
 *
 * The video is played by a frames-based player rather than the native `<video>`
 * renderable: the pre-extracted PNG frames live in memory, an animation tick
 * steps the playhead, and each frame is handed to the `<image>` renderable —
 * the same pipeline the file-tree icons use, which repaints cleanly where the
 * native video path flickers. When the user activates Continue the parent
 * navigates away, this view unmounts, the player releases the frame data, and
 * the video is fully out of RAM afterwards.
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
        <FramePlayer width={VIDEO_WIDTH} height={VIDEO_HEIGHT} />
        <text fg={palette.text} textAlign="center">
          <b>Oberon</b>
        </text>
        <Button label="Continue" onActivate={onContinue} focused={true} />
        <text fg={palette.muted} textAlign="center">
          press Ctrl+Q to quit
        </text>
      </box>
    </box>
  );
}