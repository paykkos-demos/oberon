import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from "react";
import type { BoxRenderable, KeyEvent } from "@opentui/core";
import { createStore, useStore, type StoreApi } from "zustand";

interface StopOptions {
  disabled?: boolean;
  /** Enter presses it from a text field or a list. It has the focus at first, unless another one `startsFocused`. */
  isDefault?: boolean;
  /** Escape presses it. */
  isCancel?: boolean;
  startsFocused?: boolean;
  /** The id of its text element, which gets the keys. */
  fieldId?: string;
  /** Whether Enter is for the text. Shift+Enter presses the default button then. */
  isMultiline?: boolean;
  /** What Enter and Space do. */
  press?: () => void;
  /** For keys of its own. Returns whether it used the key. */
  onKey?: (key: KeyEvent) => boolean;
}

/** Something in a modal that Tab stops at. */
export interface ModalStop extends StopOptions {
  box: RefObject<BoxRenderable | null>;
}

interface ModalFocusState {
  stops: ReadonlyMap<string, ModalStop>;
  /** The name of the stop that the user went to. */
  chosen: string | null;
  /** Scrolls the list that has no focus of its own. Returns false if all of it is visible. */
  scroll: ((key: KeyEvent) => boolean) | null;
  /** Asked at each key. While it returns false, the modal drops them. */
  takesKeys: () => boolean;
}

/** Each modal has its own, so that the one below another keeps its focus. */
export type ModalFocus = StoreApi<ModalFocusState>;

export const createModalFocus = (takesKeys = () => true): ModalFocus =>
  createStore<ModalFocusState>(() => ({ stops: new Map(), chosen: null, scroll: null, takesKeys }));

export const ModalFocusContext = createContext<ModalFocus>(createModalFocus());

/** Null while it is disabled. The focus does not jump to another button then, which a second press of Enter would hit. */
export function focusedStop({ stops, chosen }: ModalFocusState): ModalStop | null {
  const all = [...stops.values()];
  const stop = (chosen !== null && stops.get(chosen)) || all.find((each) => each.startsFocused) || all.find((each) => each.isDefault);
  return stop && !stop.disabled ? stop : null;
}

/** Makes an element reachable with Tab. The `name` is unique in its modal. The ref is for its box, whose place decides about the order. */
export function useModalStop(name: string, options: StopOptions) {
  const modal = useContext(ModalFocusContext);
  const ref = useRef<BoxRenderable | null>(null);
  const optionsRef = useRef(options);
  const { disabled, isDefault, isCancel, startsFocused, fieldId, isMultiline } = options;
  const canPress = options.press !== undefined;

  useLayoutEffect(() => {
    optionsRef.current = options;
  });
  useLayoutEffect(() => {
    const stop: ModalStop = {
      disabled,
      isDefault,
      isCancel,
      startsFocused,
      fieldId,
      isMultiline,
      box: ref,
      press: canPress ? () => optionsRef.current.press?.() : undefined,
      onKey: (key) => optionsRef.current.onKey?.(key) ?? false,
    };
    modal.setState(({ stops }) => ({ stops: new Map(stops).set(name, stop) }));
    return () => modal.setState(({ stops }) => ({ stops: new Map([...stops].filter(([, each]) => each !== stop)) }));
  }, [modal, name, disabled, isDefault, isCancel, startsFocused, fieldId, isMultiline, canPress]);

  const focused = useStore(modal, (state) => focusedStop(state)?.box === ref);
  return { ref, focused, focus: () => modal.setState({ chosen: name }) };
}

/** Lets Up and Down scroll a list while nothing else in the modal uses these keys. */
export function useModalScroll(scroll: (key: KeyEvent) => boolean): void {
  const modal = useContext(ModalFocusContext);
  const scrollRef = useRef(scroll);
  useLayoutEffect(() => {
    scrollRef.current = scroll;
  });
  useLayoutEffect(() => {
    modal.setState({ scroll: (key) => scrollRef.current(key) });
    return () => modal.setState({ scroll: null });
  }, [modal]);
}
