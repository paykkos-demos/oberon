import { useLayoutEffect, type ReactNode } from "react";
import { usePaste } from "@opentui/react";
import { useAppArea } from "./app-area";
import { Button, type ButtonProps } from "./Button";
import { useModalStore } from "./modal-store";
import { useOverlay } from "./overlay-store";
import { palette } from "./theme";

const DEFAULT_MAX_WIDTH = 60;
const MARGIN = 2;

interface ModalProps {
  label: string;
  text?: string;
  /** What comes below the text. */
  children?: ReactNode;
  /** The id of the text element in `children`, if there is one. It gets the keys. */
  fieldId?: string;
  /** Leaves out the empty row at the top, for a content that has one itself. */
  startsAtTop?: boolean;
  maxWidth?: number;
  /** Whether another modal is above this one. */
  isCovered?: boolean;
  /** The only way to close the modal. */
  buttons: ButtonProps[];
}

/** A question that has to be answered before anything else. A click outside or a key does not close it. */
export function Modal(props: ModalProps) {
  const { label, text, children, fieldId, startsAtTop = false, maxWidth = DEFAULT_MAX_WIDTH, isCovered, buttons } = props;
  const overlayRef = useOverlay(isCovered);
  const { width } = useAppArea();

  useLayoutEffect(() => {
    useModalStore.setState(({ count }) => ({ count: count + 1, fieldId: fieldId ?? null }));
    return () => useModalStore.setState(({ count }) => ({ count: count - 1, fieldId: null }));
  }, [fieldId]);
  usePaste((event) => {
    if (fieldId === undefined) event.preventDefault();
  });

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
        width={Math.min(maxWidth, width - 2 * MARGIN)}
        maxHeight="100%"
        paddingX={2}
        paddingTop={startsAtTop ? 0 : 1}
        gap={1}
      >
        {text !== undefined && (
          <box flexShrink={1} minHeight={0} overflow="hidden">
            <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
              {text}
            </text>
          </box>
        )}
        {children}
        <box flexDirection="row" flexShrink={0} flexWrap="wrap" justifyContent="flex-end" gap={1}>
          {buttons.map((button) => (
            <Button key={button.label} {...button} />
          ))}
        </box>
      </box>
    </box>
  );
}
