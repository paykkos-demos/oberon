import { IconButton } from "./IconButton";
import type { SearchOptions } from "./search-options";
import type { SearchFieldId } from "./search-store";
import { SearchField } from "./SearchField";

export interface SearchFormProps {
  options: SearchOptions;
  areDetailsOpen: boolean;
  activeField: SearchFieldId;
  focused: boolean;
  onOptions: (options: Partial<SearchOptions>) => void;
  onActivateField: (field: SearchFieldId) => void;
  onToggleDetails: () => void;
}

export function SearchForm(props: SearchFormProps) {
  const { options, areDetailsOpen, activeField, focused, onOptions, onToggleDetails } = props;
  const { matchCase, matchWord, useRegExp } = options;

  const fieldProps = (id: SearchFieldId) => ({
    value: options[id],
    focused: focused && activeField === id,
    onInput: (value: string) => {
      // The field also reports the text it was given.
      if (value !== options[id]) onOptions({ [id]: value });
    },
    onActivate: () => props.onActivateField(id),
  });

  return (
    // Its tooltips reach over everything below.
    <box flexDirection="column" flexShrink={0} paddingX={1} zIndex={2}>
      <SearchField label="Search" {...fieldProps("query")}>
        <IconButton
          icon="Aa"
          label="Match case"
          active={matchCase}
          onPress={() => onOptions({ matchCase: !matchCase })}
        />
        <IconButton
          icon="ab"
          isUnderlined
          label="Match word"
          active={matchWord}
          onPress={() => onOptions({ matchWord: !matchWord })}
        />
        <IconButton
          icon=".*"
          label="Use regular expression"
          active={useRegExp}
          onPress={() => onOptions({ useRegExp: !useRegExp })}
        />
      </SearchField>
      {/* Each row is above the ones after it, because its tooltips reach over them. */}
      <box flexDirection="row" flexShrink={0} justifyContent="flex-end" zIndex={1}>
        <IconButton
          icon="···"
          label="Toggle search details"
          // Also shows that hidden patterns limit the search.
          active={areDetailsOpen || options.include !== "" || options.exclude !== ""}
          onPress={onToggleDetails}
        />
      </box>
      {areDetailsOpen && (
        <box flexDirection="column" flexShrink={0} paddingBottom={1}>
          <SearchField label="Files to include" {...fieldProps("include")} />
          <SearchField label="Files to exclude" {...fieldProps("exclude")} />
        </box>
      )}
    </box>
  );
}
