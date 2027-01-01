import { isPlainObject, makeArrayWithLength, prop } from "@avandar/utils";
import {
  clampLayoutCount,
  getVisibleColumns,
  LEGACY_LAYOUT_LIMIT,
} from "./getVisibleColumns";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

type Slot = { label: string; content: GenericBlock[] };
/** One saved layout column and its span. */
export type ColumnSlot = { content: GenericBlock[]; span: number };
/** Ordered slots read from a saved Puck layout. */
export type BlockLayout =
  | { kind: "container"; content: GenericBlock[] }
  | { kind: "rows"; rows: ColumnSlot[][]; hidden: Slot[]; sidebarFirst?: true };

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

function _getColumnsLayout(
  props: Readonly<GenericBlock["props"]>,
): BlockLayout {
  const spans = getVisibleColumns(props);
  const columns = spans.map((span, index) => {
    return { content: _readSlot(props[`col${index + 1}`]), span };
  });
  const hidden = makeArrayWithLength(LEGACY_LAYOUT_LIMIT - spans.length).map(
    (index) => {
      const column = spans.length + index + 1;
      return {
        label: `column ${column}`,
        content: _readSlot(props[`col${column}`]),
      };
    },
  );
  return { kind: "rows", rows: [columns], hidden };
}

function _getBlockLayout(block: GenericBlock): BlockLayout | undefined {
  const { props } = block;
  switch (block.type) {
    case "CalloutBlock":
      return { kind: "container", content: [] };
    case "Card":
    case "Section":
      return { kind: "container", content: _readSlot(props.content) };
    case "Columns":
      return _getColumnsLayout(props);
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

function _getVisibleLayoutChildren(layout: BlockLayout): GenericBlock[] {
  return layout.kind === "container"
    ? layout.content
    : layout.rows.flatMap((row) => {
        return row.flatMap(prop("content"));
      });
}

function _getHiddenBlockChanges(
  options: Readonly<{
    content: readonly GenericBlock[];
    detail: string;
  }>,
): ConversionChange[] {
  const { detail, content } = options;
  return content.flatMap((block): ConversionChange[] => {
    const layout = _getBlockLayout(block);
    const children = layout ? _getVisibleLayoutChildren(layout) : [];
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
      ..._getHiddenBlockChanges({ detail, content: descendants }),
    ];
  });
}

/** Reads visible and hidden content from legacy layout blocks. */
export const LegacyBlockLayout = {
  /**
   * Reads a Puck layout as ordered slots. The converter uses the same slots to
   * reserve saved ids, convert visible children, and report hidden children.
   */
  getBlockLayout: _getBlockLayout,

  /** Gives the saved children to visit in reading order during conversion. */
  getVisibleLayoutChildren: _getVisibleLayoutChildren,

  /**
   * Gives the converter a loss to report for each block in a hidden area,
   * including descendants in generic slots.
   */
  getHiddenBlockChanges: _getHiddenBlockChanges,
};
