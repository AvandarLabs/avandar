import { msg } from "@lingui/core/macro";
import { Box, Stack } from "@mantine/core";
import {
  clampNumColumns,
  clampSpanWithinColumns,
  getSpacingFromValue,
  renderSlot,
} from "./DashboardConfigHelpers";
import type {
  AvaPageConfig,
  ColumnsProps,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { I18n } from "@lingui/core";

type ColumnSlotKey =
  | "col1"
  | "col2"
  | "col3"
  | "col4"
  | "col5"
  | "col6"
  | "col7"
  | "col8"
  | "col9"
  | "col10"
  | "col11"
  | "col12";

type SpanNumberField = {
  label: string;
  type: "number";
  min: number;
  max: number;
  step: number;
};

type ColumnsLayout = {
  gap: ReturnType<typeof getSpacingFromValue>;
  numColumns: number;
  leftSpan: number;
  rightSpan: number;
  numVisibleColumns: number;
  columnsToRender: Array<ColumnsProps["col1"]>;
};

function _createColumnSlotFields(
  i18n: I18n,
): Record<ColumnSlotKey, { label: string; type: "slot" }> {
  return {
    col1: { label: i18n._(msg`Column 1`), type: "slot" as const },
    col2: { label: i18n._(msg`Column 2`), type: "slot" as const },
    col3: { label: i18n._(msg`Column 3`), type: "slot" as const },
    col4: { label: i18n._(msg`Column 4`), type: "slot" as const },
    col5: { label: i18n._(msg`Column 5`), type: "slot" as const },
    col6: { label: i18n._(msg`Column 6`), type: "slot" as const },
    col7: { label: i18n._(msg`Column 7`), type: "slot" as const },
    col8: { label: i18n._(msg`Column 8`), type: "slot" as const },
    col9: { label: i18n._(msg`Column 9`), type: "slot" as const },
    col10: { label: i18n._(msg`Column 10`), type: "slot" as const },
    col11: { label: i18n._(msg`Column 11`), type: "slot" as const },
    col12: { label: i18n._(msg`Column 12`), type: "slot" as const },
  };
}

function _createSpanNumberField(label: string): SpanNumberField {
  return { label, type: "number" as const, min: 1, max: 12, step: 1 };
}

function _createColumnsFields(
  i18n: I18n,
): AvaPageConfig["components"]["Columns"]["fields"] {
  return {
    numColumns: _createSpanNumberField(i18n._(msg`Number of columns`)),
    leftSpan: _createSpanNumberField(i18n._(msg`Left span`)),
    rightSpan: _createSpanNumberField(i18n._(msg`Right span`)),
    gap: {
      label: i18n._(msg`Gap`),
      type: "select",
      options: [
        { label: i18n._(msg`Extra small`), value: "xs" },
        { label: i18n._(msg`Small`), value: "sm" },
        { label: i18n._(msg`Medium`), value: "md" },
        { label: i18n._(msg`Large`), value: "lg" },
      ],
    },
    collapseAt: {
      label: i18n._(msg`Collapse at`),
      type: "select",
      options: [
        { label: i18n._(msg`Small`), value: "sm" },
        { label: i18n._(msg`Medium`), value: "md" },
        { label: i18n._(msg`Large`), value: "lg" },
      ],
    },
    ..._createColumnSlotFields(i18n),
  };
}

const DEFAULT_COLUMNS_PROPS: ColumnsProps = {
  collapseAt: "md",
  gap: "md",
  numColumns: 2,
  col1: [],
  col2: [],
  col3: [],
  col4: [],
  col5: [],
  col6: [],
  col7: [],
  col8: [],
  col9: [],
  col10: [],
  col11: [],
  col12: [],
};

function _computeColumnsLayout(props: ColumnsProps): ColumnsLayout {
  const numColumns = clampNumColumns(props.numColumns);
  const leftSpan = clampSpanWithinColumns({
    numColumns,
    span: props.leftSpan ?? 1,
  });
  const rightSpanUpperBound = Math.max(1, numColumns - (leftSpan - 1));
  const rightSpan = Math.min(
    clampSpanWithinColumns({ numColumns, span: props.rightSpan ?? 1 }),
    rightSpanUpperBound,
  );
  const numVisibleColumns = numColumns - (leftSpan - 1) - (rightSpan - 1);
  const allColumns = [
    props.col1,
    props.col2,
    props.col3,
    props.col4,
    props.col5,
    props.col6,
    props.col7,
    props.col8,
    props.col9,
    props.col10,
    props.col11,
    props.col12,
  ] as const;
  return {
    gap: getSpacingFromValue(props.gap),
    numColumns,
    leftSpan,
    rightSpan,
    numVisibleColumns,
    columnsToRender: allColumns.slice(0, numVisibleColumns),
  };
}

/** Creates the Columns Puck configuration for the dashboard editor. */
export function createColumnsConfig({
  i18n,
}: Readonly<{ i18n: I18n }>): AvaPageConfig["components"]["Columns"] {
  return {
    label: i18n._(msg`Columns`),
    fields: _createColumnsFields(i18n),
    defaultProps: DEFAULT_COLUMNS_PROPS,
    render: (props) => {
      const layout = _computeColumnsLayout(props);
      return (
        <Box
          display={{ base: "flex", [props.collapseAt]: "grid" }}
          style={{
            flexDirection: "column",
            gap: layout.gap,
            gridTemplateColumns: `repeat(${layout.numColumns}, minmax(0, 1fr))`,
          }}
        >
          {layout.columnsToRender.map((col, idx) => {
            const span =
              layout.numVisibleColumns === 1
                ? layout.numColumns
                : idx === 0
                  ? layout.leftSpan
                  : idx === layout.numVisibleColumns - 1
                    ? layout.rightSpan
                    : 1;
            return (
              <Stack key={idx} gap="md" style={{ gridColumn: `span ${span}` }}>
                {renderSlot(col, { minEmptyHeight: 160 })}
              </Stack>
            );
          })}
        </Box>
      );
    },
  };
}
