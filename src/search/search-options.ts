export interface SearchOptions {
  query: string;
  matchCase: boolean;
  matchWord: boolean;
  useRegExp: boolean;
  /** File patterns, separated by commas. */
  include: string;
  exclude: string;
}

export const NO_SEARCH: SearchOptions = {
  query: "",
  matchCase: false,
  matchWord: false,
  useRegExp: false,
  include: "",
  exclude: "",
};
