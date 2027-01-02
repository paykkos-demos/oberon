import { useLayoutEffect, useState, type ReactNode } from "react";
import { usePaste } from "@opentui/react";
import { useAppArea } from "./app-area";
import { createModalFocus, focusedStop, ModalFocusContext } from "./modal-focus";
import { ModalButton, type ModalButtonProps } from "./ModalButton";
import { openModal } from "./modal-store";
import { CoveredContext, useOverlay } from "./overlay-store";
import { createQuietGuard } from "./quiet-keys";
import { palette } from "./theme";

const DEFAULT_MAX_WIDTH = 60;
const MARGIN = 2;

interface ModalProps {
  label: string;
  text?: string;
  /** What comes below the text. */
  children?: ReactNode;
  /** Leaves out the empty row at the top, for a content that has one itself. */
  startsAtTop?: boolean;
  maxWidth?: number;
  /** Whether another modal is above this one. */
  isCovered?: boolean;
  /** For a modal that comes up by itself: it takes no key until the user pauses, who may be typing elsewhere. */
  waitsForQuiet?: boolean;
  /** The only way to close the modal, with the mouse or with keys. */
  buttons: ModalButtonProps[];
}

/** A question that has to be answered before anything else. A click outside does not close it. `handleModalKey` runs its keys. */
export function Modal(props: ModalProps) {
  const { label, text, children, startsAtTop = false, maxWidth = DEFAULT_MAX_WIDTH, isCovered = false, waitsForQuiet = false, buttons } = props;
  const overlayRef = useOverlay(isCovered);
  const { width } = useAppArea();

  const [focus] = useState(() => createModalFocus(waitsForQuiet ? createQuietGuard() : undefined));
  useLayoutEffect(() => openModal(focus), [focus]);
  usePaste((event) => {
    if (focusedStop(focus.getState())?.fieldId === undefined) event.preventDefault();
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
        <CoveredContext value={isCovered}>
          <ModalFocusContext value={focus}>
            {text !== undefined && (
              <box flexShrink={1} minHeight={0} overflow="hidden">
                <text fg={palette.textDim} wrapMode="word" flexShrink={0} selectable={false}>
                  {text}
                </text>
              </box>
            )}
            {children}
            <box flexDirection="row" flexShrink={0} flexWrap="wrap" justifyContent="flex-end" gap={1}>
              {/* Not by the label, which can change while a button is pressed. */}
              {buttons.map((button, index) => (
                <ModalButton key={index} name={`button ${index}`} {...button} />
              ))}
            </box>
          </ModalFocusContext>
        </CoveredContext>
      </box>
    </box>
  );
}
