import { prop, propNotEq } from "@avandar/utils";
import { uuid } from "$/lib/uuid.ts";
import { DATA_PAGE_WIDTH_UNITS } from "$/models/DataPage/DataPageDocument/DataPageBlockSchema.ts";
import type {
  DataPageBlock,
  DataPageColumn,
  DataPageRowBlock,
  DataPageTextBlock,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";

function _makeFullRowWidths(widths: readonly number[]): number[] {
  const total = widths.reduce((sum, width) => {
    return sum + width;
  }, 0);
  let sourceEnd = 0;
  let scaledEnd = 0;
  return widths.map((width, index) => {
    sourceEnd += width;
    const remainingColumns = widths.length - index - 1;
    const idealEnd = Math.round((sourceEnd * DATA_PAGE_WIDTH_UNITS) / total);
    const nextEnd = Math.min(
      Math.max(scaledEnd + 1, idealEnd),
      DATA_PAGE_WIDTH_UNITS - remainingColumns,
    );
    const result = nextEnd - scaledEnd;
    scaledEnd = nextEnd;
    return result;
  });
}

/** Makes the empty paragraph used to keep a page or column editable. */
export function makeBlankDataPageParagraph(): DataPageTextBlock {
  return { type: "paragraph", id: uuid(), content: [] };
}

function _keepRowWithBlankColumn(options: {
  row: DataPageRowBlock;
  survivingColumn: DataPageColumn;
}): DataPageRowBlock {
  const { row, survivingColumn } = options;
  const vacatedColumn = row.columns.find(propNotEq("id", survivingColumn.id));
  const keptColumns = vacatedColumn
    ? row.columns.flatMap((column) => {
        if (column.id === survivingColumn.id) {
          return [survivingColumn];
        }
        if (column.id === vacatedColumn.id) {
          return [{ ...vacatedColumn, blocks: [makeBlankDataPageParagraph()] }];
        }
        return [];
      })
    : [
        survivingColumn,
        {
          id: uuid(),
          width: survivingColumn.width,
          blocks: [makeBlankDataPageParagraph()],
        },
      ];
  const widths = _makeFullRowWidths(keptColumns.map(prop("width")));
  return {
    ...row,
    columns: keptColumns.map((column, index) => {
      return { ...column, width: widths[index]! };
    }),
  };
}

/** Restores valid column sizes when filtering removes row contents. */
export function repairDataPageRow(
  options: Readonly<{
    row: DataPageRowBlock;
    columns: DataPageColumn[];
    hasPageOnlyBlock: (column: DataPageColumn) => boolean;
  }>,
): DataPageBlock[] {
  const { row, columns, hasPageOnlyBlock } = options;
  if (columns.length === row.columns.length) {
    return [{ ...row, columns }];
  }
  if (columns.length === 0) {
    return [];
  }
  if (columns.length === 1) {
    const survivingColumn = columns[0]!;
    if (hasPageOnlyBlock(survivingColumn)) {
      return [_keepRowWithBlankColumn({ row, survivingColumn })];
    }
    const [first, ...rest] = survivingColumn.blocks;
    // The space above belongs to the line, so what is left takes it over.
    return first === undefined
      ? []
      : first.type === "unknown" || row.spaceAbove === undefined
        ? [first, ...rest]
        : [{ ...first, spaceAbove: row.spaceAbove }, ...rest];
  }
  const widths = _makeFullRowWidths(columns.map(prop("width")));
  return [
    {
      ...row,
      columns: columns.map((column, index) => {
        return { ...column, width: widths[index]! };
      }),
    },
  ];
}
