import { match } from "ts-pattern";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** A text field with more different values than this is searched by text. */
const MAX_LISTED_VALUES = 500;

/** A field of the page's data that a new filter can be made for. */
type FilterableField = {
  /** The field's name. */
  label: string;
  dataType: AvaDataType.T;

  /**
   * The one dataset field it reads. A name found in several datasets is listed
   * once for each.
   */
  target: DataPageDocument.FieldTarget;
};

type FilterableDataset = {
  datasetId: string;

  /** How many times the page uses this data. */
  uses: number;
  columns: ReadonlyArray<{ name: string; dataType: AvaDataType.T }>;
};

/** Makes and changes the filters of a data page, for example in its editor. */
export const DataPageFilters = {
  /** A text field with more different values than this is searched by text. */
  MAX_LISTED_VALUES,

  /** The filter already on a field, among the page's or one block's own. */
  findByTarget: (options: {
    filters: readonly DataPageDocument.Filter[];
    target: Readonly<DataPageDocument.FieldTarget> | undefined;
  }): DataPageDocument.Filter | undefined => {
    const key = JSON.stringify(options.target);
    return options.filters.find(({ targets }) => {
      return targets.some((target) => {
        return JSON.stringify(target) === key;
      });
    });
  },

  /** What "Filter this page by" lists, most used on the page first. */
  getFilterableFields: (options: {
    datasets: ReadonlyArray<Readonly<FilterableDataset>>;
  }): FilterableField[] => {
    return options.datasets
      .toSorted((first, second) => {
        return second.uses - first.uses;
      })
      .flatMap(({ datasetId, columns }) => {
        return columns.map(({ name, dataType }) => {
          return {
            label: name,
            dataType,
            target: { datasetId, columnName: name },
          };
        });
      });
  },

  /**
   * A new filter on one field, showing everything, of the kind that suits it.
   */
  makeForField: (options: {
    /**
     * Always `uuid()`. No other filter on the page may have it, in a block or
     * not.
     */
    id: string;
    field: Readonly<FilterableField>;
    distinctCount: number | undefined;
  }): DataPageDocument.Filter => {
    const { id, field, distinctCount = 0 } = options;
    const base = { id, label: field.label, targets: [field.target] };
    if (field.dataType === "date" || field.dataType === "timestamp") {
      return { ...base, mode: "date_range" };
    }
    return AvaDataType.isText(field.dataType) &&
      distinctCount > MAX_LISTED_VALUES
      ? { ...base, mode: "contains", default: "" }
      : { ...base, mode: "select_multi", options: [], defaults: [] };
  },

  /** "Filter this too": every field of that dataset with the filter's name. */
  addDataset: (options: {
    filter: Readonly<DataPageDocument.Filter>;
    datasetId: string;
    columnNames: readonly string[];
  }): DataPageDocument.Filter => {
    const { filter, datasetId, columnNames } = options;
    // The name is that of the fields already filtered, not the label, which a
    // person can change.
    const names = new Set(
      filter.targets.flatMap((target) => {
        return "datasetId" in target ? [target.columnName.toLowerCase()] : [];
      }),
    );
    const added = columnNames
      .filter((columnName) => {
        return (
          names.has(columnName.toLowerCase()) &&
          !filter.targets.some((target) => {
            return (
              "datasetId" in target &&
              target.datasetId === datasetId &&
              target.columnName === columnName
            );
          })
        );
      })
      .map((columnName) => {
        return { datasetId, columnName };
      });
    return { ...filter, targets: [...filter.targets, ...added] };
  },

  /**
   * Changes how a filter accepts choices while keeping its target fields.
   * Switching between one value and several retains its options and defaults.
   */
  withMode: (
    filter: Readonly<DataPageDocument.Filter>,
    mode: DataPageDocument.Filter["mode"],
  ): DataPageDocument.Filter => {
    if (filter.mode === mode) {
      return filter;
    }
    const { id, label, targets, keepOutOfLinks } = filter;
    const base = {
      id,
      label,
      targets,
      ...(keepOutOfLinks ? { keepOutOfLinks } : {}),
    };
    const defaults = "defaults" in filter ? filter.defaults : [];
    const options = "options" in filter ? filter.options : [];
    return match(mode)
      .with("select_single", "select_multi", (selectMode) => {
        return {
          ...base,
          mode: selectMode,
          options,
          defaults:
            selectMode === "select_single"
              ? defaults
                  .filter((value) => {
                    return value.trim() !== "";
                  })
                  .slice(0, 1)
              : defaults,
        };
      })
      .with("contains", (textMode) => {
        return { ...base, mode: textMode, default: "" };
      })
      .with("date_range", (dateMode) => {
        return { ...base, mode: dateMode };
      })
      .exhaustive();
  },
};

/** Types used when choosing fields for a data page filter. */
/* oxlint-disable-next-line typescript/no-namespace */
export namespace DataPageFilters {
  /** A dataset field that the editor can offer when adding a filter. */
  export type Field = FilterableField;
}
