import { create } from "zustand";

export interface AppError {
  /** What failed, as the title of the modal. */
  label: string;
  text: string;
  /** The full paths of the files it is about. */
  paths?: readonly string[];
}

interface ErrorState {
  error: AppError | null;
  showError: (error: AppError) => void;
  closeError: () => void;
}

/** The error that `Modals` shows. A new one replaces it. */
export const useErrorStore = create<ErrorState>((set) => ({
  error: null,
  showError: (error) => set({ error }),
  closeError: () => set({ error: null }),
}));
