import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { Editor } from "@tiptap/core";

function _isTypedChoice(
  filter: Readonly<DataPageDocument.Filter>,
  test: Readonly<FilterTest> | undefined,
): boolean {
  return !!test && (filter.mode === "contains" || filter.mode === "date_range");
}

function _isFilterRenamed(
  filters: readonly DataPageDocument.Filter[],
  filter: Readonly<DataPageDocument.Filter>,
): boolean {
  return filters.some((current) => {
    return current.id === filter.id && current.label !== filter.label;
  });
}

type PageFilterEditActions = {
  choose: (filterId: string, test: FilterTest | undefined) => void;
  clearAll: () => void;
  add: (filter: DataPageDocument.Filter) => void;
  change: (filter: DataPageDocument.Filter) => void;
  remove: (filterId: string) => void;
};

function _getFilters(editor: Editor): DataPageDocument.Filter[] {
  return editor.state.doc.attrs.filters;
}

function _save({
  editor,
  filters,
  burst,
}: {
  editor: Editor;
  filters: DataPageDocument.Filter[];
  burst?: string;
}): void {
  setDataPageAttribute(editor, { name: "filters", value: filters, burst });
}

function _replace({
  editor,
  filter,
  burst,
}: {
  editor: Editor;
  filter: DataPageDocument.Filter;
  burst?: string;
}): void {
  const filters = _getFilters(editor).map((current) => {
    return current.id === filter.id ? filter : current;
  });
  _save({ editor, filters, burst });
}

function _choose({
  editor,
  filterId,
  test,
}: {
  editor: Editor;
  filterId: string;
  test: FilterTest | undefined;
}): void {
  const filter = _getFilters(editor).find(({ id }) => {
    return id === filterId;
  });
  if (filter) {
    _replace({
      editor,
      filter: FilterChoices.toDefaults(filter, test),
      burst: _isTypedChoice(filter, test)
        ? `filter-choice-${filterId}`
        : undefined,
    });
  }
}

function _forEditor(editor: Editor): PageFilterEditActions {
  return {
    choose: (filterId: string, test: FilterTest | undefined): void => {
      _choose({ editor, filterId, test });
    },
    clearAll: (): void => {
      const filters = _getFilters(editor).map((filter) => {
        return FilterChoices.toDefaults(filter, undefined);
      });
      _save({ editor, filters });
    },
    add: (filter: DataPageDocument.Filter): void => {
      _save({ editor, filters: [..._getFilters(editor), filter] });
    },
    change: (filter: DataPageDocument.Filter): void => {
      _replace({
        editor,
        filter,
        burst: _isFilterRenamed(_getFilters(editor), filter)
          ? `filter-name-${filter.id}`
          : undefined,
      });
    },
    remove: (filterId: string): void => {
      const filters = _getFilters(editor).filter(({ id }) => {
        return id !== filterId;
      });
      _save({ editor, filters });
    },
  };
}

/** Edits filters in the editor and keeps related changes in one undo step. */
export const PageFilterChanges = {
  /** Gets the page filter actions for an editor. */
  forEditor: _forEditor,

  /** Whether typing a choice belongs to one undo step. */
  isTypedChoice: _isTypedChoice,

  /** Whether the filter's current name differs from the saved one. */
  isFilterRenamed: _isFilterRenamed,
};
