import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENVELOPE } from "../fundingStage.constants";
import { AllocationCreditTotal } from "./AllocationCreditTotal";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { EnvelopePlace } from "../fundingPlan/getEnvelopesFromInput";
import type { ReactNode } from "react";

/** How far the front hangs open, and how deep the flap reaches. */
const FRONT = { open: 10, flap: 22 };

type Props = {
  requestId: string;
  index: number;
  place: EnvelopePlace;
  numArrived: number;
  numAssigned: number;
  hasTotals: boolean;
  /** How far the front has closed since the credits arrived. */
  closed: number;
  look: FundingLook;
};

/**
 * The envelope of one request. It stays quiet and open until its credits have
 * arrived over it. Then it takes their color and its front closes.
 */
export function FundingEnvelope({
  requestId,
  index,
  place,
  numArrived,
  numAssigned,
  hasTotals,
  closed,
  look,
}: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const { x, top, width } = place;
  const [right, bottom] = [x + width, top + ENVELOPE.height];
  const front = top + FRONT.open * (1 - closed);
  return (
    <g>
      <g data-envelope={requestId} data-edge={top}>
        <SteadyShape
          shape={{
            kind: "path",
            d:
              `M${x} ${front} H${right} V${bottom} H${x} Z ` +
              `M${right} ${top} L${x + width / 2} ${top + FRONT.flap} L${x} ${top}`,
          }}
          profile={profile}
          fill={look.surface}
          stroke={numArrived > 0 ? look.accent : look.frame}
          strokeWidth={look.lines.envelope}
        />
      </g>
      {hasTotals ? (
        <AllocationCreditTotal
          {...{ requestId, index, place, numArrived, numAssigned }}
          color={look.envelopeCount}
        />
      ) : undefined}
    </g>
  );
}
