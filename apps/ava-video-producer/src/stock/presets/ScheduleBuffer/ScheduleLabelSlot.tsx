import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScheduleLabelBackdrop } from "./ScheduleLabelBackdrop";
import { ScheduleValues } from "./ScheduleValues";
import type { ReactNode } from "react";

type Props = {
  index: number;
  labelField: ReadonlyArray<string | number>;
  valueField: ReadonlyArray<string | number>;
  envelopeTexts?: readonly string[];
  label: string;
  value: number;
  unitLabel: string;
  unitSlotId: string;
  showValues: boolean;
  targetX: number;
  color: string;
  numSlots: number;
};
function useScheduleLabelPlacement({
  index,
  numSlots,
}: Readonly<{ index: number; numSlots: number }>) {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slotWidth = 880 / numSlots;
  const x = 40 + index * slotWidth;
  const container = {
    left: x + 4,
    top: 418,
    width: slotWidth - 8,
    height: 155,
    radius: scales.corner(tokens.corner.cell),
    stroke: 0,
  };
  return { x, slotWidth, container };
}

/** Fixed external label slots keep duration geometry quantitatively honest. */
export function ScheduleLabelSlot({
  index,
  labelField,
  label,
  showValues,
  color,
  numSlots,
  targetX,
  ...values
}: Readonly<Props>): ReactNode {
  const { x, slotWidth, container } = useScheduleLabelPlacement({
    index,
    numSlots,
  });
  return (
    <g>
      <ScheduleLabelBackdrop
        targetX={targetX}
        index={index}
        x={x}
        slotWidth={slotWidth}
        color={color}
        container={container}
      />
      <FitText
        fit={{ slotId: labelField.join("."), fieldPath: labelField, container }}
        text={label}
        x={x + 12}
        y={440}
        width={slotWidth - 24}
        maxLines={4}
        fontSize={14}
        normalizeWhitespace
        breakLongWords
        color={color}
      />
      {showValues ? (
        <ScheduleValues {...{ ...values, container, x, slotWidth }} />
      ) : undefined}
    </g>
  );
}
