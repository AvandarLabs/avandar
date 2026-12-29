import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { MARKET_LABEL_SIZE } from "../marketLabels.constants";
import type { Input } from "../HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  lane: "household" | "basket" | "tender";
  x: number;
  y: number;
  width: number;
  bottom: number;
};

/** Attaches the same authored unit to the amount in each checkout group. */
export function MarketCheckoutUnitLabel({
  input,
  lane,
  x,
  y,
  width,
  bottom,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      text={input.labels.unit}
      fit={{ slotId: `labels.unit.${lane}`, fieldPath: ["labels", "unit"] }}
      {...{ x, y, width, bottom }}
      fontSize={MARKET_LABEL_SIZE}
      maxLines={4}
    />
  );
}
