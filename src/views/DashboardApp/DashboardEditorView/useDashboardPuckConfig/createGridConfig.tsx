import { makeArrayWithLength } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { Box, Stack } from "@mantine/core";
import {
  buildGridCellKeyFromCoordinates,
  clampNumColumns,
  clampNumRows,
  createGridCellSlotFields,
  createGridDefaultProps,
  getSpacingFromValue,
  renderSlot,
} from "./DashboardConfigHelpers";
import type { AvaPageConfig } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { I18n } from "@lingui/core";

function _createGridFields(
  i18n: I18n,
): AvaPageConfig["components"]["Grid"]["fields"] {
  return {
    numColumns: {
      label: i18n._(msg`Number of columns`),
      type: "number",
      min: 1,
      max: 12,
      step: 1,
    },
    numRows: {
      label: i18n._(msg`Number of rows`),
      type: "number",
      min: 1,
      max: 12,
      step: 1,
    },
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
    ...createGridCellSlotFields(i18n),
  };
}

/** Creates the Grid Puck configuration for the dashboard editor. */
export function createGridConfig(
  options: Readonly<{ i18n: I18n }>,
): AvaPageConfig["components"]["Grid"] {
  return {
    label: options.i18n._(msg`Grid`),
    fields: _createGridFields(options.i18n),
    defaultProps: {
      gap: "md",
      numColumns: 3,
      numRows: 2,
      ...createGridDefaultProps(),
    },
    render: (props) => {
      const gap = getSpacingFromValue(props.gap);
      const numColumns = clampNumColumns(props.numColumns);
      const numRows = clampNumRows(props.numRows);
      const gridStyle = {
        gap,
        gridTemplateColumns: `repeat(${numColumns}, minmax(0, 1fr))`,
      };
      return (
        <Stack gap={gap}>
          {makeArrayWithLength(numRows).map((_unusedRow, rowIdx) => {
            return (
              <Box key={rowIdx} display="grid" style={gridStyle}>
                {makeArrayWithLength(numColumns).map((_unusedCol, colIdx) => {
                  const key = buildGridCellKeyFromCoordinates({
                    colIdx,
                    rowIdx,
                  });
                  return (
                    <Stack key={colIdx} gap="md">
                      {renderSlot(props[key], { minEmptyHeight: 160 })}
                    </Stack>
                  );
                })}
              </Box>
            );
          })}
        </Stack>
      );
    },
  };
}
