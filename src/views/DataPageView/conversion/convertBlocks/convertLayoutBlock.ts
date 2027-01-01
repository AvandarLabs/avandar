import { isPlainObject, makeArrayWithLength, prop } from "@avandar/utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  makeBlockTextContent,
  readNonBlankBlockText,
} from "./convertTextBlock";
import {
  clampLayoutCount,
  getVisibleColumns,
  LEGACY_LAYOUT_LIMIT,
} from "./getVisibleColumns";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

type Slot = { label: string; content: GenericBlock[] };
type ColumnSlot = { content: GenericBlock[]; span: number };
type BlockLayout =
  | { kind: "container"; content: GenericBlock[] }
  | { kind: "rows"; rows: ColumnSlot[][]; hidden: Slot[]; sidebarFirst?: true };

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

function _readSlot(value: unknown): GenericBlock[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((child: unknown): GenericBlock[] => {
    if (
      !isPlainObject(child) ||
      typeof child.type !== "string" ||
      !isPlainObject(child.props)
    ) {
      return [];
    }

    if (typeof child.props.id === "string") {
      return [child as GenericBlock];
    }
    // An empty id lets the converter allocate and report a replacement.
    return [{ ...child, type: child.type, props: { ...child.props, id: "" } }];
  });
}

function _getGridLayout(props: Readonly<GenericBlock["props"]>): BlockLayout {
  const numColumns = clampLayoutCount({ value: props.numColumns, fallback: 2 });
  const numRows = clampLayoutCount({ value: props.numRows, fallback: 1 });
  const rows = makeArrayWithLength(numRows).map((rowIndex) => {
    return makeArrayWithLength(numColumns).map((columnIndex) => {
      return {
        content: _readSlot(props[`r${rowIndex + 1}c${columnIndex + 1}`]),
        span: 1,
      };
    });
  });
  const hidden = Object.entries(props).flatMap(([key, value]) => {
    const cell = /^r([1-9]\d*)c([1-9]\d*)$/.exec(key);
    if (!cell) {
      return [];
    }
    const [, row, column] = cell;
    if (Number(row) <= numRows && Number(column) <= numColumns) {
      return [];
    }
    return [
      { label: `row ${row}, column ${column}`, content: _readSlot(value) },
    ];
  });
  return { kind: "rows", rows, hidden };
}

/**
 * Reads a Puck layout as ordered slots. The converter uses the same slots to
 * reserve saved ids, convert visible children, and report hidden children.
 */
export function getBlockLayout(block: GenericBlock): BlockLayout | undefined {
  const { props } = block;
  switch (block.type) {
    case "CalloutBlock":
      return { kind: "container", content: [] };
    case "Card":
    case "Section":
      return { kind: "container", content: _readSlot(props.content) };
    case "Columns": {
      const spans = getVisibleColumns(props);
      const columns = spans.map((span, index) => {
        return { content: _readSlot(props[`col${index + 1}`]), span };
      });
      const hidden = makeArrayWithLength(
        LEGACY_LAYOUT_LIMIT - spans.length,
      ).map((index) => {
        const column = spans.length + index + 1;
        return {
          label: `column ${column}`,
          content: _readSlot(props[`col${column}`]),
        };
      });
      return { kind: "rows", rows: [columns], hidden };
    }
    case "Grid":
      return _getGridLayout(props);
    case "SidebarLayout": {
      const { sidebarSpan } = props;
      const span =
        typeof sidebarSpan === "number" && Number.isFinite(sidebarSpan)
          ? Math.min(11, Math.max(1, Math.round(sidebarSpan)))
          : 6;
      const sidebar = { content: _readSlot(props.sidebar), span };
      const main = { content: _readSlot(props.main), span: 12 - span };
      return props.sidebarPosition === "left"
        ? {
            kind: "rows",
            rows: [[sidebar, main]],
            hidden: [],
            sidebarFirst: true,
          }
        : { kind: "rows", rows: [[main, sidebar]], hidden: [] };
    }
    default:
      return undefined;
  }
}

/** Gives the saved children to visit in reading order during conversion. */
export function getVisibleLayoutChildren(layout: BlockLayout): GenericBlock[] {
  return layout.kind === "container"
    ? layout.content
    : layout.rows.flatMap((row) => row.flatMap(prop("content")));
}

/**
 * Gives the converter a loss to report for each block in a hidden area,
 * including descendants in generic slots.
 */
export function getHiddenBlockChanges(options: Readonly<{
  content: readonly GenericBlock[];
  detail: string;
}>): ConversionChange[] {
  const { detail, content } = options;
  return content.flatMap((block): ConversionChange[] => {
    const layout = getBlockLayout(block);
    const children = layout ? getVisibleLayoutChildren(layout) : [];
    const hidden =
      layout?.kind === "rows" ? layout.hidden.flatMap(prop("content")) : [];
    const generic = Object.values(block.props).flatMap((value) => {
      if (!Array.isArray(value)) {
        return [];
      }
      return value.filter((child: unknown): child is GenericBlock => {
        return (
          isPlainObject(child) &&
          typeof child.type === "string" &&
          isPlainObject(child.props) &&
          typeof child.props.id === "string"
        );
      });
    });
    // Known slots keep their layout order. Generic discovery can find the
    // same saved block in one of those slots, so deduplicate by object.
    const descendants = [...new Set([...children, ...hidden, ...generic])];
    return [
      {
        kind: "block_hidden",
        detail,
        ...(block.props.id === "" ? {} : { blockId: block.props.id }),
      },
      ...getHiddenBlockChanges({ detail, content: descendants }),
    ];
  });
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

  if (block.type === "Section") {
    const { background, maxWidth } = props;
    return [
      {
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
      },
    ];
  }

  const { tone } = props;
  return [
    {
      type: "container",
      id,
      surface: isCallout
        ? tone === "info" || tone === "warning"
          ? tone
          : "neutral"
        : "card",
      ...(title === undefined ? {} : { title }),
      blocks,
    },
  ];
}

/** Gives each column its share of a full row, rounded to whole width units. */
function _addColumnWidths(
  row: readonly ColumnSlot[],
): Array<ColumnSlot & { width: number }> {
  const total = row.reduce((sum, { span }) => sum + span, 0);
  const columns = row.map((column) => {
    return {
      ...column,
      width: Math.floor((column.span / total) * DataPageDocument.WIDTH_UNITS),
    };
  });
  const missing =
    DataPageDocument.WIDTH_UNITS -
    columns.reduce((sum, { width }) => sum + width, 0);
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
        collapseAt === "sm" ? "small" : collapseAt === "md" ? "medium" : "large";
      return `The ${layout} used ${oldGap} side by side and stacked below the ${breakpoint} window breakpoint. The converted row uses standard spacing and stacks based on page width.`;
    }
    default:
      return `The ${layout} used ${oldGap} side by side. Its converted row follows the page's standard spacing and stacking.`;
  }
}

function _convertRows(
  options: ConvertLayoutOptions & {
    layout: Extract<BlockLayout, { kind: "rows" }>;
  },
): DataPageDocument.Block[] {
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
    changes.push(...getHiddenBlockChanges({
      content,
      detail: `The block was in ${label}, a slot the page did not show.`,
    }));
  });

  const hasColumns = layout.rows.some((row) => row.length > 1);
  const keepsRows = hasColumns && !isInsideColumn;
  const id = keepsRows ? getId() : block.props.id;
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
    changes.push({ blockId: id, kind: "spacing_changed", detail: spacingDetail });
  }

  if (!keepsRows) {
    return convertChildren({
      content: getVisibleLayoutChildren(layout),
      isInsideColumn,
    });
  }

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

/** Converts layout slots to containers or rows, stacking rows inside a column. */
export function convertLayoutBlock(
  options: ConvertLayoutOptions,
): DataPageDocument.Block[] {
  const { layout } = options;
  return layout.kind === "container"
    ? _convertContainer({ ...options, layout })
    : _convertRows({ ...options, layout });
}
