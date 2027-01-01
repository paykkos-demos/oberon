import { IconButton } from "../shared/IconButton";
import type { EditCarets, HistoryStep, RestoredText } from "../shared/undo-history";
import type { SearchOptions } from "./search-options";
import { searchFieldId, type SearchFieldId } from "./search-store";
import { TextField } from "../shared/TextField";

export interface SearchFormProps {
  options: SearchOptions;
  areDetailsOpen: boolean;
  activeField: SearchFieldId;
  focused: boolean;
  onOptions: (options: Partial<SearchOptions>) => void;
  restored: RestoredText | null;
  onEditField: (field: SearchFieldId, text: string, carets: EditCarets) => void;
  onHistoryStep: (step: HistoryStep) => void;
  onRestored: () => void;
  onActivateField: (field: SearchFieldId) => void;
  onToggleDetails: () => void;
}

export function SearchForm(props: SearchFormProps) {
  const { options, areDetailsOpen, activeField, focused, onOptions, onToggleDetails } = props;
  const { matchCase, matchWord, useRegExp } = options;

  const fieldProps = (id: SearchFieldId) => ({
    id: searchFieldId(id),
    name: id,
    value: options[id],
    focused: focused && activeField === id,
    restored: props.restored,
    onEdit: (text: string, carets: EditCarets) => props.onEditField(id, text, carets),
    onHistoryStep: props.onHistoryStep,
    onRestored: props.onRestored,
    onActivate: () => props.onActivateField(id),
  });

  return (
    // Its tooltips reach over everything below.
    <box flexDirection="column" flexShrink={0} paddingX={1} zIndex={2}>
      <TextField label="Search" {...fieldProps("query")}>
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
      </TextField>
      {/* Each row is above the ones after it, because its tooltips reach over them. */}
      <box flexDirection="row" flexShrink={0} justifyContent="center" zIndex={1}>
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
          <TextField label="Files to include" {...fieldProps("include")} />
          <TextField label="Files to exclude" {...fieldProps("exclude")} />
        </box>
      )}
    </box>
  );
}
