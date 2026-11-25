import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBlockCellGeometryFromFrame } from "../getBlockCellGeometryFromFrame";
import { BlockCellLabels } from "./BlockCellLabels";
import { TransferCell } from "./TransferCell";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  blockIndex: number;
  fieldIndex: number;
};
function _getCellText({
  block,
  fieldId,
}: Readonly<{
  block: Input["blocks"][number];
  fieldId: string;
}>): string | null {
  const cell = block.cells.find(propEq("fieldId", fieldId));
  if (!cell) {
    throw new Error(`Missing block cell for field: ${fieldId}`);
  }
  return cell.text;
}
function _getCellColor(
  accent: string,
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>,
  blockIndex: number,
): string {
  return [accent, tokens.color.accentAlt, tokens.color.highlight][blockIndex];
}
/** Field identity travels with its value as block stacks become table rows. */
export function BlockCellStrip({
  input,
  frame,
  accent,
  blockIndex,
  fieldIndex,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const field = input.fields[fieldIndex];
  const block = input.blocks[blockIndex];
  const value = _getCellText({ block, fieldId: field.id });
  const labelValue = value ?? input.missingLabel;
  const pose = getBlockCellGeometryFromFrame({
    motion,
    input,
    frame,
    blockIndex,
    fieldIndex,
  });
  return (
    <g data-field={field.id} data-cell-value={labelValue}>
      <TransferCell
        cellKey={`${blockIndex}:${fieldIndex}`}
        x={pose.x}
        y={pose.y}
        width={pose.width}
        isMissing={value === null}
        color={_getCellColor(accent, tokens, blockIndex)}
      />
      <BlockCellLabels
        blockIndex={blockIndex}
        fieldIndex={fieldIndex}
        fieldLabel={field.label}
        valueText={labelValue}
        x={pose.x}
        y={pose.y}
        width={pose.width}
      />
    </g>
  );
}
