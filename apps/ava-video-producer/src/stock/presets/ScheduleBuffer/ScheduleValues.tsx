import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScheduleCheckedLabel } from "./ScheduleCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  value: number;
  valueSlotId: string;
  unitSlotId: string;
};
/** Duration values and their common unit occupy fixed external slots. */
export function ScheduleValues({
  value,
  valueSlotId,
  unitSlotId,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <ScheduleCheckedLabel
        slotId={valueSlotId}
        text={Number(value.toFixed(1)).toString()}
      />
      <ScheduleCheckedLabel
        slotId={unitSlotId}
        color={tokens.color.textMuted}
      />
    </g>
  );
}
