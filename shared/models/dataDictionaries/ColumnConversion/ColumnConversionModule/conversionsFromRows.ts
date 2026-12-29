import type {
  ColumnConversionRows,
  ColumnConversionT,
} from "$/models/dataDictionaries/ColumnConversion/ColumnConversion.types.ts";

type Binding = ColumnConversionRows["bindings"][number];

type Lookups = {
  columnsById: Map<string, ColumnConversionRows["columns"][number]>;
  codeListsById: Map<string, ColumnConversionRows["codeLists"][number]>;
  copyNamesByBindingId: Map<string, string>;
};

function _byId<Row extends { id: string }>(
  rows: readonly Row[],
): Map<string, Row> {
  return new Map(
    rows.map((row) => {
      return [row.id, row] as const;
    }),
  );
}

function _getCopyNamesByBindingId(
  columns: ColumnConversionRows["columns"],
): Map<string, string> {
  return new Map(
    columns.flatMap((column) => {
      return column.dictionaryBindingId === undefined
        ? []
        : [[column.dictionaryBindingId, column.name] as const];
    }),
  );
}

function _toConversion({
  binding,
  lookups,
}: {
  binding: Binding;
  lookups: Lookups;
}): ColumnConversionT | undefined {
  const column = lookups.columnsById.get(binding.datasetColumnId);
  const codeList =
    binding.codeListId === undefined
      ? undefined
      : lookups.codeListsById.get(binding.codeListId);
  const pairs = binding.pinnedPairs ?? codeList?.pairs;
  if (binding.mode !== "convert" || !column || pairs === undefined) {
    return undefined;
  }
  return {
    datasetColumnId: binding.datasetColumnId,
    direction: binding.direction,
    pairs,
    isOrdered:
      binding.pinnedPairs === undefined
        ? (codeList?.isOrdered ?? false)
        : (binding.pinnedIsOrdered ?? false),
    overrides: binding.valueOverrides,
    keepsOriginalAs: binding.keepsOriginal
      ? lookups.copyNamesByBindingId.get(binding.id)
      : undefined,
    outputDataType: column.dataType === "bigint" ? "bigint" : "varchar",
    inputDataType: binding.replacedDataType,
  };
}

/**
 * Each convert binding's conversion, by dataset column id. Pinned pairs win
 * over the live list. A reference binding, a binding whose column is not
 * among `rows.columns`, and a live binding whose code list is not among
 * `rows.codeLists` convert nothing and are left out. Pass every column of
 * the dataset, keep-original copies included, so `keepsOriginalAs` can be
 * found.
 */
export function fromRows(
  rows: Readonly<ColumnConversionRows>,
): Map<string, ColumnConversionT> {
  const lookups: Lookups = {
    columnsById: _byId(rows.columns),
    codeListsById: _byId(rows.codeLists),
    copyNamesByBindingId: _getCopyNamesByBindingId(rows.columns),
  };
  const result = new Map<string, ColumnConversionT>();
  rows.bindings.forEach((binding) => {
    const conversion = _toConversion({ binding, lookups });
    if (conversion !== undefined) {
      result.set(binding.datasetColumnId, conversion);
    }
  });
  return result;
}
