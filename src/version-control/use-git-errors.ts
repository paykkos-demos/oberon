import { useEffect, useRef } from "react";
import { useErrorStore } from "../shared/error-store";
import type { FolderGitStatus } from "./use-git-status";

/** Another program can disturb git for a moment, which is not worth a modal. */
export const GIT_ERROR_DELAY_MS = 1500;

/** Shows a modal when git keeps failing: once for each error, until git works again. */
export function useGitErrors({ isRead, error }: Pick<FolderGitStatus, "isRead" | "error">): void {
  const shownRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isRead) return;
    if (error === null) {
      shownRef.current = null;
      return;
    }
    if (error === shownRef.current) return;
    const timer = setTimeout(() => {
      shownRef.current = error;
      useErrorStore.getState().showError({
        label: "git error",
        text: `Git does not work here, so the branch and the changed files are missing.\n\n${error}`,
      });
    }, GIT_ERROR_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isRead, error]);
}
