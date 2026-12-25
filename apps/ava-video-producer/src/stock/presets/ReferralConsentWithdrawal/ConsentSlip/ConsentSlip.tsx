import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRowMiddle, SLIP } from "../consentLayout.constants";
import { useSlipLabels } from "./useSlipLabels";
import type { Input } from "../ReferralConsentWithdrawal.schema";
import type { SlipPose } from "../useConsentScene";
import type { ReactNode } from "react";

type Props = { slip: SlipPose; input: Input; accent: string };

/**
 * One permission the participant gave, with whom it is for and what for. It
 * turns over its middle, and its words turn with it, so they never stand off
 * the paper.
 */
export function ConsentSlip({
  slip,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { index, permission, turn, isWithdrawn, top, height } = slip;
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ink = useCardInk("surface");
  const labels = useSlipLabels({ slip, input });
  const middle = getRowMiddle(index);
  const share = height / SLIP.height;
  return (
    <g data-permission={permission.id} data-withdrawn={turn === 1}>
      <SteadyRect
        data-slip={permission.id}
        x={SLIP.x}
        y={top}
        width={SLIP.width}
        height={height}
        rx={scales.corner(5)}
        fill={color.surface}
        stroke={isWithdrawn ? color.highlight : accent}
      />
      <g
        opacity={Math.abs(2 * turn - 1)}
        transform={`translate(0 ${middle * (1 - share)}) scale(1 ${share})`}
      >
        {labels.map((label) => {
          return <LabelInRoom key={label.fit.slotId} {...label} color={ink} />;
        })}
      </g>
    </g>
  );
}
