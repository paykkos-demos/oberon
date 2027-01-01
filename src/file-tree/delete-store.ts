import { create } from "zustand";
import { isInside } from "../shared/moved-path";
import { listContents, type ContentList } from "./list-contents";

interface DeleteState extends ContentList {
  /** The files and folders that the modal asks about. Empty while it is closed. */
  targets: readonly string[];
  /** The open folder, which the rows start at. */
  root: string;
  /** Whether the rows are complete. */
  isListed: boolean;
  isDeleting: boolean;
  /** Why the last try failed. */
  error: string | null;
  /** Opens the modal and lists everything that would go. `error` is for what is left after a try. */
  ask: (paths: readonly string[], root: string, error?: string) => Promise<void>;
  start: () => void;
  close: () => void;
}

const CLOSED = { targets: [], root: "", rows: [], width: 0, isListed: false, isDeleting: false, error: null };

/** Leaves out what is in another one of the folders, and so goes with it. */
export const outermost = (paths: readonly string[]) =>
  paths.filter((file) => !paths.some((other) => other !== file && isInside(file, other)));

let listing = new AbortController();

/** The files and folders to delete, and the list of everything in them. */
export const useDeleteStore = create<DeleteState>((set) => ({
  ...CLOSED,

  ask: async (paths, root, error) => {
    listing.abort();
    listing = new AbortController();
    const { signal } = listing;
    const targets = outermost(paths);
    set({ ...CLOSED, targets, root, error: error ?? null });
    const list = await listContents(targets, root, signal, set);
    if (!signal.aborted) set({ ...list, isListed: true });
  },

  start: () => set({ isDeleting: true, error: null }),

  close: () => {
    listing.abort();
    set(CLOSED);
  },
}));
