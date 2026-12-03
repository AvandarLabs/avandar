import { Pill } from "../../graphics-common/Pill";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Props as LineTraceProps } from "./LineTrace.types";
import type { ReactNode } from "react";

type Props = {
  textSlots: readonly SingleLineTextSlot[];
  accent: LineTraceProps["accent"];
};

/** Renders the fictional-data badge pill for LineTrace. */
export function ChartBadge({ textSlots, accent }: Readonly<Props>): ReactNode {
  const slot = getChartSlot(textSlots, "displayCopy.fictionalData");
  return (
    <Pill
      fit={getFitFromSlot(slot)}
      x={748}
      y={44}
      width={148}
      text={slot.text}
      color={accent}
    />
  );
}
