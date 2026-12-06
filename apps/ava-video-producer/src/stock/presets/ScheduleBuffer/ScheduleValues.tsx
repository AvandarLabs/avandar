import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScheduleValue } from "./ScheduleValue";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: number;
  valueField: ReadonlyArray<string | number>;
  envelopeTexts?: readonly string[];
  container: TextFitContainer;
  unitLabel: string;
  x: number;
  slotWidth: number;
};
/** Duration values and their common unit occupy fixed external slots. */
export function ScheduleValues({
  value,
  valueField,
  envelopeTexts,
  container,
  unitLabel,
  x,
  slotWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <ScheduleValue
        text={Number(value.toFixed(1)).toString()}
        x={x + 12}
        width={slotWidth - 24}
        fieldPath={valueField}
        container={container}
        envelopeTexts={envelopeTexts}
      />
      <FitText
        fit={{ slotId: "unitLabel", fieldPath: ["unitLabel"], container }}
        text={unitLabel}
        x={x + 12}
        y={543}
        width={slotWidth - 24}
        maxLines={2}
        fontSize={12}
        normalizeWhitespace
        breakLongWords
        color={tokens.color.textMuted}
      />
    </g>
  );
}
