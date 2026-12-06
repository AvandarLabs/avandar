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
  showValues: boolean;
  targetX: number;
  color: string;
  numSlots: number;
};
/** Fixed external label slots keep duration geometry quantitatively honest. */
export function ScheduleLabelSlot(props: Readonly<Props>): ReactNode {
  const { index, labelField, label, showValues, color } = props;
  const { x, slotWidth, container } = useScheduleLabelPlacement(
    index,
    props.numSlots,
  );
  return (
    <g>
      <ScheduleLabelBackdrop
        targetX={props.targetX}
        index={index}
        x={x}
        slotWidth={slotWidth}
        color={color}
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
        <ScheduleValues
          {...props}
          container={container}
          x={x}
          slotWidth={slotWidth}
        />
      ) : undefined}
    </g>
  );
}

function useScheduleLabelPlacement(index: number, numSlots: number) {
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
