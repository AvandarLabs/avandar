import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENVELOPE } from "../fundingStage.constants";
import { FundingCount } from "../FundingText/FundingCount";
import type { EnvelopePlace } from "../fundingPlan/getEnvelopesFromInput";
import type { ReactNode } from "react";

/** From the right edge of the envelope, and from its top. */
const PLACE = { right: 14, middle: 24 };

type Props = {
  requestId: string;
  index: number;
  place: EnvelopePlace;
  numArrived: number;
  /** All credits that are to arrive. */
  numAssigned: number;
  color: string;
};

/** Counts the credits that have arrived, on the face of their envelope. */
export function AllocationCreditTotal({
  requestId,
  index,
  place: { x, top, width },
  numArrived,
  numAssigned,
  color,
}: Readonly<Props>): ReactNode {
  const { roughness } = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  return (
    <FundingCount
      numCredits={numArrived}
      x={x + width - PLACE.right}
      middle={top + PLACE.middle}
      anchor="end"
      color={color}
      data={{ "data-allocation-total": requestId }}
      fit={{
        slotId: `requests.${index}.allocatedCredits`,
        fieldPath: ["allocations"],
        bounds: {
          x: x + 1,
          y: top + 1,
          width: width - 2,
          height: ENVELOPE.height - 2,
        },
        envelopeTexts: ["0", String(numAssigned)],
        unsupportedGeometry: roughness ? "rough-shape" : undefined,
      }}
    />
  );
}
