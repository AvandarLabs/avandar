import { prop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { MultiSelect } from "@mantine/core";
import { useMemo, useState } from "react";
import { DataCatalogFacetClearButton } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFacetClearButton";
import { DataCatalogFacetOption } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFacetOption";
import { DataCatalogFacetPill } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFacetPill";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFilterRail.module.css";
import { FACET_DROPDOWN_PROPS } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/facetDropdownProps";
import { filterAndRankByTokenSearch } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/tokenSearch/tokenSearch";
import type { CatalogFacetOption } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { ComboboxItem, ComboboxParsedItem } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  /** The facet's visible name, which also labels its combobox. */
  label: string;

  /** What the combobox reads while nothing is chosen, such as "All topics". */
  placeholder: string;
  options: readonly CatalogFacetOption[];
  chosenValues: readonly string[];

  /**
   * What the closed field reads when this facet has nothing to offer, such
   * as "No topics".
   */
  emptyPlaceholder: string;

  /** True while a new search's counts are still being worked out. */
  isCountLoading: boolean;
  onChange: (chosenValues: string[]) => void;

  /**
   * Called with what the user types into the combobox, for a facet whose
   * options are searched outside it.
   */
  onSearchChange?: (search: string) => void;
};

/** Ranks the dropdown's options by how well they match what was typed. */
function _filterBySearch(input: {
  options: ComboboxParsedItem[];
  search: string;
}): ComboboxParsedItem[] {
  return filterAndRankByTokenSearch(input.options, input.search, (option) => {
    if ("group" in option) {
      // Mantine types group labels as any node. These groups are plain text.
      return typeof option.group === "string" ? option.group : "";
    }
    return option.label;
  });
}

function _buildFacetSelectData({
  options,
  chosenValues,
}: Readonly<{
  options: readonly CatalogFacetOption[];
  chosenValues: readonly string[];
}>): { countsByValue: Map<string, number | undefined>; items: ComboboxItem[] } {
  const countsByValue = new Map(
    options.map((option) => {
      return [option.value, option.count];
    }),
  );
  // A chosen value the counts no longer offer still needs an item, or its
  // pill would render blank and could not be removed.
  const missingChosenValues = chosenValues.filter((value) => {
    return !countsByValue.has(value);
  });
  const items = [...options.map(prop("value")), ...missingChosenValues].map(
    (value) => {
      return { value, label: value };
    },
  );
  return { countsByValue, items };
}

type UseFacetSelectStateResult = {
  search: string;
  onSearchChange: (nextSearch: string) => void;
  countsByValue: Map<string, number | undefined>;
  items: ComboboxItem[];
  closedPlaceholder: string | undefined;
  hasChosenValues: boolean;
  onClear: () => void;
};

function useFacetSelectState(props: Props): UseFacetSelectStateResult {
  const [search, setSearch] = useState("");
  const { countsByValue, items } = useMemo(() => {
    return _buildFacetSelectData({
      options: props.options,
      chosenValues: props.chosenValues,
    });
  }, [props.options, props.chosenValues]);
  const hasChosenValues = props.chosenValues.length > 0;
  const isEmpty = props.options.length === 0;
  // A facet with nothing to offer stays on screen and says so. While counts
  // are still loading, the ordinary placeholder stays: "No topics" would
  // claim the search had none before the search had answered.
  const closedPlaceholder = hasChosenValues
    ? undefined
    : props.isCountLoading || !isEmpty
      ? props.placeholder
      : props.emptyPlaceholder;

  return {
    search,
    onSearchChange: (nextSearch) => {
      setSearch(nextSearch);
      props.onSearchChange?.(nextSearch);
    },
    countsByValue,
    items,
    closedPlaceholder,
    hasChosenValues,
    onClear: () => {
      props.onChange([]);
    },
  };
}

const FACET_MULTI_SELECT_BASE_PROPS = {
  searchable: true,
  filter: _filterBySearch,
  comboboxProps: FACET_DROPDOWN_PROPS,
  maxDropdownHeight: 320,
  classNames: { label: css.dataCatalogFilterRailFacetLabel },
};

/**
 * One multi-choice facet as a searchable combobox. Typing narrows the
 * options by every fragment typed ("ty gov" finds "City government"), each
 * option shows how many results choosing it would leave, and each chosen
 * value sits in the field as a removable pill.
 */
export function DataCatalogFacetSelect(props: Props): ReactNode {
  const { t } = useLingui();
  const state = useFacetSelectState(props);

  const rightSection = state.hasChosenValues ? (
    <DataCatalogFacetClearButton label={props.label} onClear={state.onClear} />
  ) : undefined;

  return (
    <MultiSelect
      {...FACET_MULTI_SELECT_BASE_PROPS}
      label={props.label}
      placeholder={state.closedPlaceholder}
      data={state.items}
      value={[...props.chosenValues]}
      onChange={props.onChange}
      searchValue={state.search}
      onSearchChange={state.onSearchChange}
      nothingFoundMessage={t`No matches`}
      // Once a value is chosen, the clear button takes the chevron's place
      // without padding every pill for a hidden chevron in the narrow rail.
      rightSection={rightSection}
      rightSectionPointerEvents={state.hasChosenValues ? "all" : "none"}
      renderOption={({ option, checked }) => {
        return (
          <DataCatalogFacetOption
            label={option.label}
            count={state.countsByValue.get(option.value)}
            isCountLoading={props.isCountLoading}
            search={state.search}
            isChecked={checked === true}
          />
        );
      }}
      renderPill={({ option, value, onRemove, disabled }) => {
        return (
          <DataCatalogFacetPill
            pillLabel={option?.label ?? String(value)}
            disabled={disabled}
            onRemove={onRemove}
          />
        );
      }}
    />
  );
}
