import { Motion } from "../../../../motion";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getPickerResultDisplay,
  RESULT_CARD_CORNER,
} from "../GroupedValuePickerTextGeometry";
import { PickerDerivedResultUnit } from "./PickerDerivedResultUnit";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};

/** Frames the derived result takes to slide into place. */
const ATTACH_FRAMES = 33;

/** Displays the exact aggregate, missing value, and unit. */
export function PickerDerivedResult(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const labelSlot = useStockWrappedTextSlot("derivedResult.label");
  const valueSlot = useStockWrappedTextSlot("derivedResult.value");
  const { value, result, unit } = getPickerResultDisplay(input);
  const attachment = Motion.ramp({
    frame,
    at: 106,
    dur: motion.scale(ATTACH_FRAMES),
    easing: motion.travel.easing,
  });
  const translateX = Motion.mix({ t: attachment, from: 25, to: 0 });
  return (
    <g
      data-exact-result={value === null ? "null" : value}
      data-result-unit={value === null ? "" : unit}
      opacity={attachment}
      transform={`translate(${translateX} 0)`}
    >
      <StockRect
        data-derived-result="true"
        x={645}
        y={340}
        width={267}
        height={195}
        rx={scales.corner(RESULT_CARD_CORNER)}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <LabelSlots
        labels={[
          [input.labels.result, 660, 365, 237, 14, 3],
          [result, 660, 422, 237, 20, 3],
        ]}
        slotContexts={[labelSlot, valueSlot]}
      />
      {value !== null ? <PickerDerivedResultUnit unit={unit} /> : null}
    </g>
  );
}
