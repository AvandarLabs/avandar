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
  return (
    !!test && (filter.mode === "contains" || filter.mode === "date_range")
  );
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

/** What the author can do with the page's filters. Each is an undo step. */
export function makePageFilterChanges(editor: Editor) {
  const getFilters = (): DataPageDocument.Filter[] => {
    return editor.state.doc.attrs.filters;
  };
  const save = (filters: DataPageDocument.Filter[], burst?: string) => {
    setDataPageAttribute(editor, { name: "filters", value: filters, burst });
  };
  const replace = (filter: DataPageDocument.Filter, burst?: string) => {
    save(
      getFilters().map((current) => {
        return current.id === filter.id ? filter : current;
      }),
      burst,
    );
  };
  return {
    choose: (filterId: string, test: FilterTest | undefined) => {
      const filter = getFilters().find(({ id }) => {
        return id === filterId;
      });
      if (filter) {
        replace(
          FilterChoices.toDefaults(filter, test),
          isTypedChoice(filter, test)
            ? `filter-choice-${filterId}`
            : undefined,
        );
      }
    },
    clearAll: () => {
      save(
        getFilters().map((filter) => {
          return FilterChoices.toDefaults(filter, undefined);
        }),
      );
    },
    add: (filter: DataPageDocument.Filter) => {
      save([...getFilters(), filter]);
    },
    change: (filter: DataPageDocument.Filter) => {
      replace(
        filter,
        isFilterRenamed(getFilters(), filter)
          ? `filter-name-${filter.id}`
          : undefined,
      );
    },
    remove: (filterId: string) => {
      save(
        getFilters().filter(({ id }) => {
          return id !== filterId;
        }),
      );
    },
  };
}
