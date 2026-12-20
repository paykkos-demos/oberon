/**
 * The file tree's context menu: a modal, right-click menu that appears at the
 * pointer and offers the four verbs — Open, Rename, Delete, Move — over the
 * rows the menu acts on.
 *
 * ## Why a modal overlay
 *
 * The menu is modal: while it is open, it owns the keyboard and the pointer, and
 * nothing beneath it can be acted on. That is the whole point of a context menu —
 * the user has said "I want to do something to these rows", and the menu is the
 * surface they answer from. So the menu is drawn as an overlay on top of the
 * panels, with a transparent full-screen backdrop beneath it: the backdrop catches
 * any click that lands outside the menu and closes it, the same way a click on the
 * desktop in Finder or on the editor in VSCode dismisses the menu.
 *
 * The backdrop is a box, not a renderable that "eats" the click on its own: it is
 * a full-screen box whose own `onMouseUp` closes the menu, sitting at a lower
 * `zIndex` than the menu. A click that lands on the menu hits the menu (the menu
 * is above the backdrop), and a click that lands anywhere else hits the backdrop.
 * There is no third case.
 *
 * ## Position
 *
 * The menu is anchored to the pointer's position at the moment it opened, the way
 * Finder and VSCode do: it appears at the cursor, not at the row. The anchor is
 * the (x, y) cell the right-click landed on, stored in the context-menu store, and
 * the menu is an absolutely-positioned box placed at that cell. Because the anchor
 * is a cell in the render region, the menu is a child of the view's root box, so
 * its absolute position is measured from the root's own origin — the top-left of
 * the render region — which is exactly the coordinate space the anchor lives in.
 *
 * ## Interaction
 *
 * The menu is driven by both devices, the same way the rest of the UI is:
 *  - the pointer: moving over an option highlights it, clicking it activates it;
 *  - the keyboard: the arrows move the highlight, Enter activates, Escape closes.
 *
 * The highlighted option is the one the pointer or the keyboard has landed on; the
 * store owns which that is, so the two devices drive one shared state. Activating an
 * option closes the menu — UI-only for now, no action runs yet.
 *
 * Like `Button` and the panels, this component only renders state; the parent
 * decides what each interaction means. It reads the menu's state from the
 * context-menu store and reports an activation, a highlight, or a close back
 * through the store's actions, so no component keeps a private copy of the menu's
 * state.
 */
import { useTerminalDimensions } from "@opentui/react";
import { CONTEXT_MENU_ITEMS, useContextMenuStore } from "../../store/context-menu";
import { palette } from "../../theme";

/**
 * The menu's own chrome: the rounded border and the padding around the options.
 * The border is the highlight tone, the same tone a focused panel carries, so the
 * menu reads as the brightest, most-acted-upon thing on screen while it is open.
 */
const MENU_BORDER = palette.highlight;
const MENU_SURFACE = palette.panel;
const MENU_TITLE_COLOR = palette.textDim;

/**
 * The context menu: a modal overlay that lists the options over the rows the menu
 * acts on, anchored at the pointer, on a full-screen backdrop that closes it on any
 * click outside the menu.
 *
 * The component is fully driven by the context-menu store: it reads whether the menu
 * is open, where it is anchored, and which option is highlighted, and it reports an
 * activation, a highlight, or a close through the store's actions. When the menu is
 * closed the component renders nothing, so the backdrop is not on screen and the
 * panels beneath it keep receiving the pointer.
 */
export function ContextMenu() {
  const open = useContextMenuStore((s) => s.open);
  const anchor = useContextMenuStore((s) => s.anchor);
  const highlightedIndex = useContextMenuStore((s) => s.highlightedIndex);
  const closeMenu = useContextMenuStore((s) => s.closeMenu);
  const setHighlight = useContextMenuStore((s) => s.setHighlight);
  const activate = useContextMenuStore((s) => s.activate);

  const { width: termWidth, height: termHeight } = useTerminalDimensions();

  // The menu only exists while it is open and anchored. When it is closed there is
  // nothing to draw, and the backdrop is not on screen, so the panels beneath it
  // keep receiving the pointer.
  if (!open || anchor === null) return null;

  // The menu's height is its options plus its border; its width is decided by the
  // longest label. Both are read from the options themselves, so the menu never
  // clips a label and never leaves a blank row.
  const menuHeight = CONTEXT_MENU_ITEMS.length + 2; // one row per option + the border
  const menuWidth = Math.max(
    ...CONTEXT_MENU_ITEMS.map((item) => item.label.length),
  ) + 4; // the longest label + the border and the padding on each side

  // The menu is anchored at the pointer, but it must not hang off the edge of the
  // screen: if the anchor sits so close to the bottom or the right that the menu
  // would not fit, the menu is pulled back so it does. The pull-back is the least
  // that fits — the menu is never moved further than it has to be — so it lands as
  // close to the pointer as the screen allows.
  const top = Math.max(0, Math.min(anchor.y, termHeight - menuHeight));
  const left = Math.max(0, Math.min(anchor.x, termWidth - menuWidth));

  return (
    <>
      {/*
        The backdrop: a transparent, full-screen box beneath the menu that catches
        any click that lands outside the menu and closes it. It sits at a lower
        zIndex than the menu, so a click that lands on the menu hits the menu, and
        a click that lands anywhere else hits the backdrop. It is transparent — it
        paints nothing of its own — so the panels beneath it stay visible while the
        menu is open.
      */}
      <box
        position="absolute"
        top={0}
        left={0}
        width="100%"
        height="100%"
        zIndex={999}
        onMouseUp={() => closeMenu()}
      />

      {/*
        The menu itself: a bordered, titled box placed at the anchor, listing the
        options. The highlighted option — the one the pointer or the keyboard has
        landed on — is painted on the raised hover surface, the selection's own
        highlight, with a bright label; the rest sit on the menu's own surface with
        a dim label, so the highlighted option reads as the one about to be acted
        on.
      */}
      <box
        position="absolute"
        top={top}
        left={left}
        zIndex={1000}
        border
        borderStyle="rounded"
        borderColor={MENU_BORDER}
        backgroundColor={MENU_SURFACE}
        flexDirection="column"
        paddingX={1}
        paddingY={0}
        width={menuWidth}
        onMouseUp={(e) => e.stopPropagation()}
      >
        {CONTEXT_MENU_ITEMS.map((item, index) => {
          const highlighted = index === highlightedIndex;
          return (
            <box
              key={item.id}
              flexDirection="row"
              backgroundColor={highlighted ? palette.surfaceHover : MENU_SURFACE}
              onMouseOver={() => setHighlight(index)}
              onMouseUp={() => activate()}
            >
              <text fg={highlighted ? palette.text : palette.textDim}>
                {item.label}
              </text>
            </box>
          );
        })}
      </box>
    </>
  );
}