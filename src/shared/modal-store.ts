import { create } from "zustand";

interface ModalState {
  /** How many modals are open. While there are any, no key or paste reaches the app. */
  count: number;
  /** The id of the text element in the open modal. It is the only one that still gets keys. */
  fieldId: string | null;
}

export const useModalStore = create<ModalState>(() => ({ count: 0, fieldId: null }));

export const isModalOpen = () => useModalStore.getState().count > 0;

export const modalFieldId = () => useModalStore.getState().fieldId;
