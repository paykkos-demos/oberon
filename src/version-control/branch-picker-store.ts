import { create } from "zustand";
import type { Branch } from "./read-branches";
import type { SwitchProblem } from "./switch-problem";

interface BranchPickerState {
  isOpen: boolean;
  /** Null until git has answered. */
  branches: readonly Branch[] | null;
  /** Why the branches could not be read. */
  error: string | null;
  /** The `ref` of the selected branch. */
  selected: string | null;
  /** Why a switch to the selected branch is not possible, or to any if none is selected. */
  problem: SwitchProblem | null;
  /** The branch that `problem` is about. Until it is the selected one, nobody knows whether a switch is possible. */
  checked: string | null;
  work: "fetching" | "switching" | "deleting" | null;
  /** The branch that the user is asked about before it is deleted, and how many commits only it has. Null if git cannot tell. */
  deletion: { branch: Branch; ownCommits: number | "counting" | null } | null;
  /** Whether the last fetch worked, for a word about it. */
  isFetched: boolean;
}

export const CLOSED_PICKER: BranchPickerState = {
  isOpen: false,
  branches: null,
  error: null,
  selected: null,
  problem: null,
  checked: null,
  work: null,
  deletion: null,
  isFetched: false,
};

/** The window for choosing a branch. `src/app/pick-branch.ts` opens and fills it. */
export const useBranchPickerStore = create<BranchPickerState>(() => CLOSED_PICKER);
