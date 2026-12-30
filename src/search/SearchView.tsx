import { palette } from "../shared/theme";
import { ResultHeader, type ResultHeaderProps } from "./ResultHeader";
import { SearchForm, type SearchFormProps } from "./SearchForm";
import { SearchResults, type SearchResultsProps } from "./SearchResults";

interface SearchViewProps {
  focused: boolean;
  form: Omit<SearchFormProps, "focused">;
  header: ResultHeaderProps;
  results: Omit<SearchResultsProps, "focused" | "surface">;
}

/** The search form, and the results below it. */
export function SearchView({ focused, form, header, results }: SearchViewProps) {
  return (
    <box flexDirection="column" flexGrow={1} minHeight={0}>
      <SearchForm {...form} focused={focused} />
      <ResultHeader {...header} />
      <SearchResults {...results} focused={focused} surface={focused ? palette.surfaceFocus : palette.panel} />
    </box>
  );
}
