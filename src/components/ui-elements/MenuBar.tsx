/**
 * The menu bar: a single-row strip at the top of the app, carrying the "File"
 * menu and, while it is open, the dropdown of its options.
 *
 * ## Layout
 *
 * The bar is one row tall, sitting above the views in the app's root column.
 * The "File" title is its only entry: a click on it opens the dropdown, the
 * same way a click on a menu title in a desktop menu bar opens its menu. The
 * dropdown is an absolutely positioned overlay anchored directly beneath the
 * title, on a full-screen backdrop that catches any click outside the menu and
 * closes it — the same modal, two-layer structure the context menu uses: the
 * backdrop at a lower zIndex, the menu above it, so a click that lands on the
 * menu hits the menu, and a click that lands anywhere else hits the backdrop.
 *
 * ## Interaction
 *
 * The menu is driven by both devices, the same way the rest of the UI is:
 *  - the pointer: moving over an option highlights it, clicking it activates it;
 *  - the keyboard: the arrows move the highlight, Enter activates, Escape
 *    closes. The parent owns the global key handler and routes keys here while
 *    the menu is open, so this component only renders state and reacts to
 *    clicks.
 *
 * Like `Button` and the panels, this component only renders state; the parent
 * decides what each interaction means. It reads the menu's state from the
 * menu-bar store and reports an activation, a highlight, or a close through the
 * store's actions and the parent's callbacks, so no component keeps a private
 * copy of the menu's state.
 */
import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { MENU_ITEMS, useMenuBarStore, type MenuItemId } from "../../store/menu-bar";
import { palette } from "../../theme";

export interface MenuBarProps {
  /** Called when the user activates "Open Folder". The parent decides what that means. */
  onOpenFolder: () => void;
  /** Called when the user activates "Exit". The parent decides what that means. */
  onExit: () => void;
}

/**
 * The dropdown's own chrome: the rounded border and the padding around the
 * options. The border is the highlight tone, the same tone the context menu
 * carries, so the dropdown reads as the brightest, most-acted-upon thing on
 * screen while it is open.
 */
const DROPDOWN_BORDER = palette.highlight;
const DROPDOWN_SURFACE = palette.panel;

/**
 * The horizontal offset of the dropdown from the left edge of the screen, in
 * columns: the dropdown hangs directly beneath the "File" title, aligned with
 * the title's own text, so the menu reads as falling out of the title it came
 * from.
 */
const DROPDOWN_LEFT = 2;

/**
 * The menu bar: a one-row strip carrying the "File" title, and — while the
 * menu is open — the dropdown of its options on a full-screen backdrop that
 * closes it on any click outside.
 *
 * The component is fully driven by the menu-bar store: it reads whether the
 * menu is open and which option is highlighted, and it reports an activation,
 * a highlight, or a close through the store's actions and the parent's
 * callbacks. When the menu is closed the component renders only the strip, so
 * the views beneath it keep receiving the pointer.
 */
export function MenuBar({ onOpenFolder, onExit }: MenuBarProps) {
  const open = useMenuBarStore((s) => s.open);
  const highlightedIndex = useMenuBarStore((s) => s.highlightedIndex);
  const toggleMenu = useMenuBarStore((s) => s.toggleMenu);
  const closeMenu = useMenuBarStore((s) => s.closeMenu);
  const setHighlight = useMenuBarStore((s) => s.setHighlight);

  // The pointer's position over the title is a transient, local state, the same
  // kind a scroll mirror or a double-click timer is: it is not shared across
  // components, so it never goes into a store. The title's hover is decided here
  // and nowhere else, the same way the tab bar's and the panels' hovers are.
  const [hovered, setHovered] = useState(false);

  // Activate an option: the menu closes, then the parent's action for the
  // option runs. The pointer and the keyboard drive one shared state — the
  // highlighted option — so both devices land on the same dispatch; the
  // keyboard path is routed by the parent's global key handler, which reads
  // the highlight from this same store.
  const activate = (id: MenuItemId) => {
    closeMenu();
    if (id === "open-folder") onOpenFolder();
    else onExit();
  };

  return (
    <>
      {/*
        The strip itself: one row, on the panel surface, carrying the "File"
        title. The title is the menu's only handle: a click on it opens the
        dropdown (or closes it, if the click somehow lands while the menu is
        already up).

        The title carries three visual states, the same language the tab bar's
        chips use, so the eye is always drawn to the title and to whatever is
        under the pointer:
         - open:   the menu is open, the title sits on the raised surface with a
                   bold bright label, the "pressed button" state;
         - hovered: the pointer is over the title, it sits on the hover surface
                   with a bright label, a step down from open;
         - idle:   flat panel surface with a dim label.

        The open state wins over a hover, so the title the user is acting on
        stays the most raised thing on the strip even while the pointer rests on
        an inactive option.
      */}
      <box
        flexDirection="row"
        height={1}
        flexShrink={0}
        backgroundColor={palette.panel}
      >
        <box
          paddingLeft={2}
          paddingRight={2}
          backgroundColor={
            open ? palette.surfaceFocus : hovered ? palette.surfaceHover : palette.panel
          }
          onMouseOver={() => setHovered(true)}
          onMouseOut={() => setHovered(false)}
          onMouseUp={() => toggleMenu()}
        >
          <text
            fg={open || hovered ? palette.text : palette.textDim}
            attributes={open ? TextAttributes.BOLD : undefined}
          >
            File
          </text>
        </box>
      </box>

      {open && (
        <>
          {/*
            The backdrop: a transparent, full-screen box beneath the dropdown
            that catches any click that lands outside the menu and closes it,
            the same way a click on the desktop in Finder or on the editor in
            VSCode dismisses the menu. It sits at a lower zIndex than the
            dropdown, so a click that lands on the menu hits the menu, and a
            click that lands anywhere else hits the backdrop.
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
            The dropdown: a bordered box placed directly beneath the title,
            listing the options. The highlighted option — the one the pointer or
            the keyboard has landed on — is painted on the raised hover surface,
            the selection's own highlight, with a bright label; the rest sit on
            the dropdown's own surface with a dim label, so the highlighted
            option reads as the one about to be acted on.
          */}
          <box
            position="absolute"
            top={1}
            left={DROPDOWN_LEFT}
            zIndex={1000}
            border
            borderStyle="rounded"
            borderColor={DROPDOWN_BORDER}
            backgroundColor={DROPDOWN_SURFACE}
            flexDirection="column"
            paddingX={1}
            onMouseUp={(e) => e.stopPropagation()}
          >
            {MENU_ITEMS.map((item, index) => {
              const highlighted = index === highlightedIndex;
              return (
                <box
                  key={item.id}
                  flexDirection="row"
                  backgroundColor={
                    highlighted ? palette.surfaceHover : DROPDOWN_SURFACE
                  }
                  onMouseOver={() => setHighlight(index)}
                  onMouseUp={() => activate(item.id)}
                >
                  <text fg={highlighted ? palette.text : palette.textDim}>
                    {item.label}
                  </text>
                </box>
              );
            })}
          </box>
        </>
      )}
    </>
  );
}