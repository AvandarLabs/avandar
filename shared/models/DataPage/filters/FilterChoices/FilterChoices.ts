import { match, P } from "ts-pattern";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { getIsoDateFromText } from "$/models/DataPage/filters/getIsoDateFromText/getIsoDateFromText.ts";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types.ts";

/**
 * What is chosen now, by filter id, for page filters and blocks' own filters
 * alike. A filter with no key is not in use. For example, a filter bar shows
 * these and a block reads them to know which rows to keep.
 */
export type FilterChoices = Readonly<Record<string, FilterTest>>;

function _getDefault(
  filter: Readonly<DataPageDocument.Filter>,
): FilterTest | undefined {
  return match(filter)
    .with(
      { mode: P.union("select_single", "select_multi") },
      ({ defaults }) => {
        const values = defaults
          .map((value) => {
            return value.trim();
          })
          .filter(Boolean);
        return values.length > 0 ? { in: values } : undefined;
      },
    )
    .with({ mode: "contains" }, (textFilter) => {
      const contains = textFilter.default.trim();
      return contains ? { contains } : undefined;
    })
    .with({ mode: "date_range" }, ({ start, end }) => {
      const from = getIsoDateFromText(start);
      const to = getIsoDateFromText(end);
      return from || to
        ? { ...(from ? { from } : {}), ...(to ? { to } : {}) }
        : undefined;
    })
    .exhaustive();
}

function _fromDefaults(
  filters: ReadonlyArray<DataPageDocument.Filter>,
): FilterChoices {
  return Object.fromEntries(
    filters.flatMap((filter) => {
      const test = _getDefault(filter);
      return test ? [[filter.id, test]] : [];
    }),
  );
}

/**
 * Relates what is chosen in a page's filters to the start stored with the page,
 * for example to open a page with its choices or to save a new start.
 */
export const FilterChoices = {
  /** The start of the page's filters and of every block's own filters. */
  fromDocument: (document: Readonly<DataPageDocument.T>): FilterChoices => {
    return _fromDefaults([
      ...document.filters,
      ...DataPageDocument.getGadgetBlocks(document).flatMap((block) => {
        return block.ownFilters ?? [];
      }),
    ]);
  },

  /** The start of the given filters, leaving out those that keep every row. */
  fromDefaults: _fromDefaults,

  /** What one filter starts with, or undefined when it keeps every row. */
  getDefault: _getDefault,

  /**
   * The same filter, starting with this choice. An undefined choice, or one of
   * another kind than the filter's, makes it start with every row.
   */
  toDefaults: (
    filter: Readonly<DataPageDocument.Filter>,
    test: Readonly<FilterTest> | undefined,
  ): DataPageDocument.Filter => {
    return match(filter)
      .with(
        { mode: P.union("select_single", "select_multi") },
        (selectFilter) => {
          return {
            ...selectFilter,
            defaults: test && "in" in test ? [...test.in] : [],
          };
        },
      )
      .with({ mode: "contains" }, (textFilter) => {
        return {
          ...textFilter,
          default: test && "contains" in test ? test.contains : "",
        };
      })
      .with({ mode: "date_range" }, ({ start, end, ...dateFilter }) => {
        const range =
          test && ("from" in test || "to" in test) ? test : undefined;
        return {
          ...dateFilter,
          ...(range?.from ? { start: range.from } : {}),
          ...(range?.to ? { end: range.to } : {}),
        };
      })
      .exhaustive();
  },
};
