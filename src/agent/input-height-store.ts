import { create } from "zustand";

/** Four lines and the frame. */
export const MIN_INPUT_HEIGHT = 6;
export const DEFAULT_INPUT_HEIGHT = MIN_INPUT_HEIGHT;
export const MIN_OUTPUT_HEIGHT = 5;

interface InputHeightStore {
  /** The rows of the input panel that the user chose. In a low window, it gets fewer. */
  inputHeight: number;
  setInputHeight: (height: number) => void;
}

export const useInputHeightStore = create<InputHeightStore>((set) => ({
  inputHeight: DEFAULT_INPUT_HEIGHT,
  setInputHeight: (inputHeight) => set({ inputHeight }),
}));

/** The height the input gets: the wanted one, as far as both panels keep their minimum. */
export function fitInputHeight(wanted: number, available: number): number {
  return Math.max(MIN_INPUT_HEIGHT, Math.min(wanted, available - MIN_OUTPUT_HEIGHT));
}
