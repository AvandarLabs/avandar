import { FIT_TEXT_SIZES } from "../../primitives/FitText/wrapTextToLines";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerCopyFromFrame } from "./getPickerCopyFromFrame";
import { PickerLabel } from "./PickerLabel";
import { usePickerCopyFill } from "./usePickerCardInk";
import { usePickerStroke } from "./usePickerStroke";
import type { PickerValueGroup } from "./getPickerGroupsFromInput";
import type { PickerType } from "./getPickerLabelLayout";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  groups: readonly PickerValueGroup[];
  /** The size of the values, in their records and on their copies. */
  type: PickerType;
};
/** A value copy's corner before the corner style scales it. */
const COPY_CORNER = 3;
const COPY_WIDTH = 134;
/** Between the edge of a copy and its text. */
const INSET = 3;
const TEXT_WIDTH = COPY_WIDTH - 2 * INSET;
const MISSING_COPY_WIDTH = 20;
/** The sign for a missing value fills its small card. */
const SIGN_TYPE: PickerType = {
  fontSize: FIT_TEXT_SIZES[0],
  drop: 0,
};
/** A complete source value becomes a readable stack or calculation operand. */
export function PickerValueCopy(props: Readonly<Props>): ReactNode {
  const { input, index, frame, groups } = props;
  const fill = usePickerCopyFill();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = usePickerStroke("hairline");
  const copy = getPickerCopyFromFrame({ input, index, frame, groups, motion });
  if (!copy) {
    return null;
  }
  const isMissing = input.observations[index].value === null;
  const { text, x, y, top, height } = copy;
  const left = x - INSET;
  const width = isMissing ? MISSING_COPY_WIDTH : COPY_WIDTH;
  const radius = scales.corner(COPY_CORNER);
  const box = { left, top, width, height, radius, stroke: strokeWidth / 2 };
  return (
    <g data-picker-copy={copy.id} opacity={copy.opacity}>
      <SteadyRect
        data-picker-copy-body={copy.id}
        {...{ width, height, strokeWidth, fill }}
        x={left}
        y={top}
        rx={radius}
        stroke={props.accent}
      />
      <PickerLabel
        {...{ text, x, y }}
        card="copy"
        width={TEXT_WIDTH}
        maxLines={2}
        bottom={top + height - 1}
        type={isMissing ? SIGN_TYPE : props.type}
        fit={{
          slotId: `copies.${index}`,
          fieldPath: ["observations", index, "value"],
          container: box,
        }}
      />
    </g>
  );
}
