import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { Editor } from "@tiptap/core";

/** Typing a word or a date is one step to undo. A ticked box is its own. */
export function isTypedChoice(
  filter: Readonly<DataPageDocument.Filter>,
  test: Readonly<FilterTest> | undefined,
): boolean {
  return !!test && (filter.mode === "contains" || filter.mode === "date_range");
}

/** Whether a filter was given another name than the one it has in `filters`. */
export function isFilterRenamed(
  filters: readonly DataPageDocument.Filter[],
  filter: Readonly<DataPageDocument.Filter>,
): boolean {
  return filters.some((current) => {
    return current.id === filter.id && current.label !== filter.label;
  });
}

type PageFilterChanges = {
  choose: (filterId: string, test: FilterTest | undefined) => void;
  clearAll: () => void;
  add: (filter: DataPageDocument.Filter) => void;
  change: (filter: DataPageDocument.Filter) => void;
  remove: (filterId: string) => void;
};

/** What the author can do with the page's filters. Each is an undo step. */
export function makePageFilterChanges(editor: Editor): PageFilterChanges {
  const getFilters = (): DataPageDocument.Filter[] => {
    return editor.state.doc.attrs.filters;
  };
  const save = ({
    filters,
    burst,
  }: {
    filters: DataPageDocument.Filter[];
    burst?: string;
  }) => {
    setDataPageAttribute(editor, { name: "filters", value: filters, burst });
  };
  const replace = ({
    filter,
    burst,
  }: {
    filter: DataPageDocument.Filter;
    burst?: string;
  }) => {
    save({
      filters: getFilters().map((current) => {
        return current.id === filter.id ? filter : current;
      }),
      burst,
    });
  };
  return {
    choose: (filterId: string, test: FilterTest | undefined): void => {
      const filter = getFilters().find(({ id }) => {
        return id === filterId;
      });
      if (filter) {
        replace({
          filter: FilterChoices.toDefaults(filter, test),
          burst: isTypedChoice(filter, test)
            ? `filter-choice-${filterId}`
            : undefined,
        });
      }
    },
    clearAll: (): void => {
      save({
        filters: getFilters().map((filter) => {
          return FilterChoices.toDefaults(filter, undefined);
        }),
      });
    },
    add: (filter: DataPageDocument.Filter): void => {
      save({ filters: [...getFilters(), filter] });
    },
    change: (filter: DataPageDocument.Filter): void => {
      replace({
        filter,
        burst: isFilterRenamed(getFilters(), filter)
          ? `filter-name-${filter.id}`
          : undefined,
      });
    },
    remove: (filterId: string): void => {
      save({
        filters: getFilters().filter(({ id }) => {
          return id !== filterId;
        }),
      });
    },
  };
}
