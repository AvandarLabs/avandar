import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBlockCellGeometryFromFrame } from "../getBlockCellGeometryFromFrame";
import { TransferCell } from "./TransferCell";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  blockIndex: number;
  fieldIndex: number;
};
function _getCellFromFieldId({
  block,
  fieldId,
}: Readonly<{
  block: Input["blocks"][number];
  fieldId: string;
}>): Input["blocks"][number]["cells"][number] {
  const cell = block.cells.find(propEq("fieldId", fieldId));
  if (!cell) {
    throw new Error(`Missing block cell for field: ${fieldId}`);
  }
  return cell;
}
function useCellStripLabels({
  cellIndex,
  blockIndex,
  fieldIndex,
  field,
  value,
  x,
  y,
  width,
  missingLabel,
}: Readonly<CellStripLabelsProps>): ComponentProps<typeof LabelSlots> {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container: TextFitContainer = _getCellContainer({
    x,
    y,
    width,
    radius: scales.corner(5),
  });
  const valuePath =
    value === null
      ? ["missingLabel"]
      : ["blocks", blockIndex, "cells", cellIndex, "text"];
  return {
    fits: [
      {
        slotId: `cells.${blockIndex}.${fieldIndex}.field`,
        fieldPath: ["fields", fieldIndex, "label"],
        container,
      },
      {
        slotId: `cells.${blockIndex}.${fieldIndex}.value`,
        fieldPath: valuePath,
        container,
      },
    ],
    labels: [
      [field.label, x + 10, y - 30, width - 20, 12, 3],
      [value ?? missingLabel, x + 10, y + 25, width - 20, 12, 3],
    ],
  };
}

function _getCellContainer({
  x,
  y,
  width,
  radius,
}: Readonly<{
  x: number;
  y: number;
  width: number;
  radius: number;
}>): TextFitContainer {
  return { left: x, top: y - 44, width, height: 108, radius, stroke: 0.5 };
}

/** Field identity travels with its value as block stacks become table rows. */
export function BlockCellStrip(props: Readonly<Props>): ReactNode {
  const { input, frame, accent, blockIndex, fieldIndex } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const field = input.fields[fieldIndex],
    block = input.blocks[blockIndex];
  // RepeatingBlocksToTable.schema verifies exactly one keyed cell for
  // every field in each block.
  const cell = _getCellFromFieldId({ block, fieldId: field.id });
  const value = cell.text;
  const cellIndex = block.cells.indexOf(cell);
  const geometry = getBlockCellGeometryFromFrame({
    motion,
    input,
    frame,
    blockIndex,
    fieldIndex,
  });
  const color = [accent, tokens.color.accentAlt, tokens.color.highlight][
    blockIndex
  ];
  return (
    <g data-field={field.id} data-cell-value={value ?? input.missingLabel}>
      <TransferCell
        cellKey={`${blockIndex}:${fieldIndex}`}
        {...geometry}
        isMissing={value === null}
        color={color}
      />
      <LabelSlots
        {...useCellStripLabels({
          cellIndex,
          blockIndex,
          fieldIndex,
          field,
          value,
          ...geometry,
          missingLabel: input.missingLabel,
        })}
      />
    </g>
  );
}

type CellStripLabelsProps = Pick<Props, "blockIndex" | "fieldIndex"> & {
  cellIndex: number;
  field: Input["fields"][number];
  value: string | null;
  x: number;
  y: number;
  width: number;
  missingLabel: string;
};
