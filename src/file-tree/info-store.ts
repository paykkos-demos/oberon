import { create } from "zustand";
import { readFileInfo, type FileInfo } from "./file-info";
import { EMPTY_FOLDER, folderSize, type FolderSize } from "./folder-size";

interface InfoState {
  /** The file or folder that the modal is about, or null while it is closed. */
  target: string | null;
  /** Null if the item cannot be read. `error` then says why. */
  info: FileInfo | null;
  error: string | null;
  /** What is in a folder, as far as it is added up. Null for a file. */
  content: FolderSize | null;
  isComplete: boolean;
  /** Whether the section with the contributors is open. */
  showsContributors: boolean;
  toggleContributors: () => void;
  /** Opens the modal, which does not wait for the size of a folder. */
  show: (path: string) => Promise<void>;
  close: () => void;
}

const CLOSED = { target: null, info: null, error: null, content: null, isComplete: false, showsContributors: false };

let counting = new AbortController();

function problemOf(error: unknown): string {
  const { code, message } = error as NodeJS.ErrnoException;
  return code === "ENOENT" ? "This item no longer exists." : message;
}

/** The item whose details the modal shows. They are read once, when it opens. */
export const useInfoStore = create<InfoState>((set) => ({
  ...CLOSED,

  show: async (target) => {
    counting.abort();
    counting = new AbortController();
    const { signal } = counting;
    let info: FileInfo;
    try {
      info = readFileInfo(target);
    } catch (error) {
      set({ ...CLOSED, target, error: problemOf(error) });
      return;
    }
    const isFolder = info.size === null;
    set({ ...CLOSED, target, info, content: isFolder ? EMPTY_FOLDER : null, isComplete: !isFolder });
    if (!isFolder) return;
    const content = await folderSize(target, signal, (soFar) => set({ content: soFar }));
    if (!signal.aborted) set({ content, isComplete: true });
  },

  toggleContributors: () => set((state) => ({ showsContributors: !state.showsContributors })),

  close: () => {
    counting.abort();
    set(CLOSED);
  },
}));
