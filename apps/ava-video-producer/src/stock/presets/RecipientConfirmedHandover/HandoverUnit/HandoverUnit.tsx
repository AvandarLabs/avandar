import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getHandoverPositionFromInputAndFrame } from "../getHandoverPositionFromInputAndFrame";
import { getShelfSlot } from "../handoverScheduleHelpers";
import { HANDOVER_SYMBOLS } from "../handoverSymbols.constants";
import { UnitCard } from "./UnitCard";
import type { getHandoverSchedule } from "../handoverScheduleHelpers";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  contentIndex: number;
  unitIndex: number;
  accent: string;
  selection: ReturnType<typeof getHandoverSchedule>[number] | undefined;
};
/** Every offered unit moves once or remains on the delivery table. */
export function HandoverUnit({
  input,
  frame,
  contentIndex,
  unitIndex,
  accent,
  selection,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const content = input.contents[contentIndex];
  const { x, y, travel } = getHandoverPositionFromInputAndFrame({
    selection,
    frame,
    contentIndex,
    unitIndex,
    shelfSlot: getShelfSlot({ content, unitIndex }),
    motion,
  });
  const waiting = travel === 0;
  return (
    <g
      data-good={content.id}
      data-unit={unitIndex}
      data-owner={travel === 1 ? "basket" : travel === 0 ? "delivery" : "mat"}
      data-x={x}
      data-y={y}
      opacity={waiting ? 1 - tokens.alpha.tint : 1}
      transform={`translate(${x} ${y})`}
    >
      <UnitCard accent={accent} />
      <SteadyShape
        shape={{ kind: "path", d: HANDOVER_SYMBOLS[content.symbol] }}
        profile={tokens.sketch.shape}
        stroke={accent}
        fill="none"
      />
    </g>
  );
}
