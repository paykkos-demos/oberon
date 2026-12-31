import { useLayoutEffect } from "react";
import { usePaste } from "@opentui/react";
import { useAppArea } from "./app-area";
import { Button, type ButtonProps } from "./Button";
import { useModalStore } from "./modal-store";
import { useOverlay } from "./overlay-store";
import { palette } from "./theme";

const MAX_WIDTH = 60;
const MARGIN = 2;

interface ModalProps {
  label: string;
  text: string;
  /** The only way to close the modal. */
  buttons: ButtonProps[];
}

/** A question that has to be answered before anything else. A click outside or a key does not close it. */
export function Modal({ label, text, buttons }: ModalProps) {
  const overlayRef = useOverlay();
  const { width } = useAppArea();

  useLayoutEffect(() => {
    useModalStore.setState(({ count }) => ({ count: count + 1 }));
    return () => useModalStore.setState(({ count }) => ({ count: count - 1 }));
  }, []);
  usePaste((event) => event.preventDefault());

  return (
    // Covers the whole app, so that nothing behind it can be clicked. It is above the menus.
    <box
      position="absolute"
      top={0}
      left={0}
      width="100%"
      height="100%"
      zIndex={2000}
      alignItems="center"
      justifyContent="center"
    >
      <box
        ref={overlayRef}
        border
        borderStyle="rounded"
        borderColor={palette.highlight}
        title={` ${label} `}
        titleColor={palette.text}
        titleAlignment="center"
        backgroundColor={palette.panel}
        flexDirection="column"
        width={Math.min(MAX_WIDTH, width - 2 * MARGIN)}
        maxHeight="100%"
        paddingX={2}
        paddingTop={1}
        gap={1}
      >
        <box flexShrink={1} minHeight={0} overflow="hidden">
          <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
            {text}
          </text>
        </box>
        <box flexDirection="row" flexShrink={0} justifyContent="flex-end" gap={1}>
          {buttons.map((button) => (
            <Button key={button.label} {...button} />
          ))}
        </box>
      </box>
    </box>
  );
}
