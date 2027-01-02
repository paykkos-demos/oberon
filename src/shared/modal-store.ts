import { create } from "zustand";
import { focusedStop, type ModalFocus } from "./modal-focus";

interface ModalState {
  /** The open modals, with the top one last. While there are any, no key or paste reaches the app. */
  modals: readonly ModalFocus[];
}

const useModalStore = create<ModalState>(() => ({ modals: [] }));

/** Returns what closes it again. */
export function openModal(modal: ModalFocus): () => void {
  useModalStore.setState(({ modals }) => ({ modals: [...modals, modal] }));
  return () => useModalStore.setState(({ modals }) => ({ modals: modals.filter((each) => each !== modal) }));
}

/** The modal that gets the keys. */
export const topModal = () => useModalStore.getState().modals.at(-1) ?? null;

export const isModalOpen = () => topModal() !== null;

/** The id of the text element that has the focus in the top modal. It is the only one that still gets keys. */
export function modalFieldId(): string | null {
  const modal = topModal();
  return (modal && focusedStop(modal.getState())?.fieldId) ?? null;
}
