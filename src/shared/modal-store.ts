import { create } from "zustand";

/** How many modals are open. While there are any, no key or paste reaches the app. */
export const useModalStore = create<{ count: number }>(() => ({ count: 0 }));

export const isModalOpen = () => useModalStore.getState().count > 0;
