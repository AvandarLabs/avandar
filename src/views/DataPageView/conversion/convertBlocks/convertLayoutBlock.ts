import {
  getHiddenBlockChanges,
  getVisibleLayoutChildren,
} from "./readBlockLayout";
import type { BlockLayout, ColumnSlot } from "./readBlockLayout";

export {
  getBlockLayout,
  getVisibleLayoutChildren,
  getHiddenBlockChanges,
} from "./readBlockLayout";

import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  makeBlockTextContent,
  readNonBlankBlockText,
} from "./convertTextBlock";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

type ConvertLayoutOptions = Readonly<{
  block: GenericBlock;
  layout: BlockLayout;
  isInsideColumn: boolean;
  getId: () => string;
  makeId: (id: string) => string;
  convertChildren: (options: {
    content: readonly GenericBlock[];
    isInsideColumn: boolean;
  }) => DataPageDocument.Block[];
  changes: ConversionChange[];
}>;

function _reportContainerSpacing({
  block,
  id,
  isEmpty,
  changes,
}: Readonly<{
  block: GenericBlock;
  id: string;
  isEmpty: boolean;
  changes: ConversionChange[];
}>): void {
  const { props } = block;
  const { padding } = props;
  if (
    block.type === "Section" &&
    typeof padding === "string" &&
    padding !== "md"
  ) {
    changes.push({
      blockId: id,
      kind: "spacing_changed",
      detail: isEmpty
        ? `The empty section and its ${padding} padding were removed.`
        : `The section used ${padding} padding. Its spacing now follows the page's container styles.`,
    });
  }
}

type MakeContainerOptions = {
  block: GenericBlock;
  id: string;
  isCallout: boolean;
  title: string | undefined;
  blocks: DataPageDocument.Block[];
};

function _makeContainer({
  block,
  id,
  isCallout,
  title,
  blocks,
}: Readonly<MakeContainerOptions>): DataPageDocument.ContainerBlock {
  const { props } = block;
  if (block.type === "Section") {
    const { background, maxWidth } = props;
    return {
      type: "container",
      id,
      surface: background === "subtle" ? "subtle" : "none",
      ...(maxWidth === "full"
        ? {}
        : {
            maxWidth:
              maxWidth === "narrow" || maxWidth === "wide"
                ? maxWidth
                : "normal",
          }),
      blocks,
    };
  }

  const { tone } = props;
  return {
    type: "container",
    id,
    surface: isCallout
      ? tone === "info" || tone === "warning"
        ? tone
        : "neutral"
      : "card",
    ...(title === undefined ? {} : { title }),
    blocks,
  };
}

function _convertContainer(
  options: ConvertLayoutOptions & {
    layout: Extract<BlockLayout, { kind: "container" }>;
  },
): DataPageDocument.ContainerBlock[] {
  const {
    block,
    layout,
    isInsideColumn,
    getId,
    makeId,
    convertChildren,
    changes,
  } = options;
  const { props } = block;
  const isCallout = block.type === "CalloutBlock";
  const title =
    block.type === "Section" ? undefined : readNonBlankBlockText(props.title);
  const body = isCallout ? makeBlockTextContent(props.body) : [];
  const blocks = isCallout
    ? []
    : convertChildren({ content: layout.content, isInsideColumn });
  const isEmpty =
    blocks.length === 0 && title === undefined && body.length === 0;
  const id = isEmpty ? props.id : getId();
  _reportContainerSpacing({ block, id, isEmpty, changes });
  if (isEmpty) {
    return [];
  }

  if (blocks.length === 0) {
    blocks.push({
      type: "paragraph",
      id: makeId(`${id}--p`),
      content: body,
    });
  }

  return [_makeContainer({ block, id, isCallout, title, blocks })];
}

/** Gives each column its share of a full row, rounded to whole width units. */
function _addColumnWidths(
  row: readonly ColumnSlot[],
): Array<ColumnSlot & { width: number }> {
  const total = row.reduce((sum, { span }) => {
    return sum + span;
  }, 0);
  const columns = row.map((column) => {
    return {
      ...column,
      width: Math.floor((column.span / total) * DataPageDocument.WIDTH_UNITS),
    };
  });
  const missing =
    DataPageDocument.WIDTH_UNITS -
    columns.reduce((sum, { width }) => {
      return sum + width;
    }, 0);
  return columns.map((column, index) => {
    return index < missing ? { ...column, width: column.width + 1 } : column;
  });
}

function _getRowSpacingDetail(options: {
  block: GenericBlock;
  keepsRows: boolean;
}): string | undefined {
  const { block, keepsRows } = options;
  const { type, props } = block;
  if (type !== "Columns" && type !== "Grid" && type !== "SidebarLayout") {
    return undefined;
  }
  const { gap, collapseAt } = props;
  const oldGap =
    gap === "xs"
      ? "an extra small gap"
      : gap === "sm"
        ? "a small gap"
        : gap === "lg"
          ? "a large gap"
          : "a medium gap";
  if (type === "Grid") {
    return keepsRows
      ? `The grid used ${oldGap}. It now uses standard row spacing, and its columns stack on narrow pages.`
      : `The grid used ${oldGap} between rows. Its blocks now use the page's standard block spacing.`;
  }
  const layout = type === "SidebarLayout" ? "sidebar layout" : "columns";
  switch (collapseAt) {
    case "sm":
    case "md":
    case "lg": {
      const breakpoint =
        collapseAt === "sm"
          ? "small"
          : collapseAt === "md"
            ? "medium"
            : "large";
      return `The ${layout} used ${oldGap} side by side and stacked below the ${breakpoint} window breakpoint. The converted row uses standard spacing and stacks based on page width.`;
    }
    default:
      return `The ${layout} used ${oldGap} side by side. Its converted row follows the page's standard spacing and stacking.`;
  }
}

type RowConversionOptions = ConvertLayoutOptions & {
  layout: Extract<BlockLayout, { kind: "rows" }>;
};

function _reportRowChanges({
  options,
  id,
  hasColumns,
  keepsRows,
}: Readonly<{
  options: RowConversionOptions;
  id: string;
  hasColumns: boolean;
  keepsRows: boolean;
}>): void {
  const { block, layout, isInsideColumn, changes } = options;
  if (isInsideColumn && hasColumns) {
    changes.push({
      blockId: id,
      kind: "rows_stacked",
      detail: "The columns inside this column are now stacked.",
    });
  }
  if (layout.sidebarFirst) {
    changes.push({
      blockId: id,
      kind: "phone_order",
      detail: "The sidebar now comes before the main content on phones.",
    });
  }

  const hasOneColumnGridGap =
    block.type === "Grid" && !hasColumns && layout.rows.length > 1;
  const spacingDetail =
    keepsRows || hasOneColumnGridGap
      ? _getRowSpacingDetail({ block, keepsRows })
      : undefined;
  if (spacingDetail !== undefined) {
    changes.push({
      blockId: id,
      kind: "spacing_changed",
      detail: spacingDetail,
    });
  }
}

function _createRows({
  layout,
  id,
  makeId,
  convertChildren,
}: Readonly<{
  layout: RowConversionOptions["layout"];
  id: string;
  makeId: ConvertLayoutOptions["makeId"];
  convertChildren: ConvertLayoutOptions["convertChildren"];
}>): DataPageDocument.RowBlock[] {
  return layout.rows.map((row, rowIndex): DataPageDocument.RowBlock => {
    const rowId = rowIndex === 0 ? id : makeId(`${id}--r${rowIndex + 1}`);
    const columns = _addColumnWidths(row).map(
      ({ content, width }, index): DataPageDocument.Column => {
        const columnId = makeId(`${rowId}--c${index + 1}`);
        // A column's conversion flattens every nested row, including in boxes.
        const blocks = convertChildren({
          content,
          isInsideColumn: true,
        }) as DataPageDocument.CellBlock[];
        if (blocks.length === 0) {
          blocks.push({
            type: "paragraph",
            id: makeId(`${columnId}--p`),
            content: [],
          });
        }
        return { id: columnId, width, blocks };
      },
    );
    return { type: "row", id: rowId, columns };
  });
}

function _convertRows(options: RowConversionOptions): DataPageDocument.Block[] {
  const {
    block,
    layout,
    isInsideColumn,
    getId,
    makeId,
    convertChildren,
    changes,
  } = options;
  layout.hidden.forEach(({ label, content }) => {
    changes.push(
      ...getHiddenBlockChanges({
        content,
        detail: `The block was in ${label}, a slot the page did not show.`,
      }),
    );
  });

  const hasColumns = layout.rows.some((row) => {
    return row.length > 1;
  });
  const keepsRows = hasColumns && !isInsideColumn;
  const id = keepsRows ? getId() : block.props.id;
  _reportRowChanges({ options, id, hasColumns, keepsRows });
  if (!keepsRows) {
    return convertChildren({
      content: getVisibleLayoutChildren(layout),
      isInsideColumn,
    });
  }

  return _createRows({ layout, id, makeId, convertChildren });
}

/** Converts layout slots, stacking nested rows inside columns. */
export function convertLayoutBlock(
  options: ConvertLayoutOptions,
): DataPageDocument.Block[] {
  const { layout } = options;
  return layout.kind === "container"
    ? _convertContainer({ ...options, layout })
    : _convertRows({ ...options, layout });
}
