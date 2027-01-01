import { createNameStore } from "./name-store";

/** The id of the text element with the name. */
export const NEW_ITEM_FIELD_ID = "new-item-name";

export interface NewItemTarget {
  /** The folder that the item will be in. */
  folder: string;
  isDirectory: boolean;
}

/** The file or folder to create, and its name. */
export const useNewItemStore = createNameStore<NewItemTarget>(NEW_ITEM_FIELD_ID, () => "");
