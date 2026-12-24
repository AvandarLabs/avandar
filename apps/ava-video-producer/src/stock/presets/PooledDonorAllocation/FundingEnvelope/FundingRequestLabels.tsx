import { FundingLabel } from "../FundingText/FundingLabel";
import { getFirstLineMiddle } from "../FundingText/getFirstLineMiddle";
import { useFundingLabelSlots } from "../FundingText/useFundingLabelSlots";
import { RequestLabelTag } from "../RequestTag/RequestLabelTag";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { EnvelopePlace } from "../fundingPlan/getEnvelopesFromInput";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

/** The middle of a tag and the start of the words, from the envelope. */
const PLACE = { tagX: 12, wordsX: 32, top: 506, bottom: 549.5 };

type Props = {
  requests: Input["requests"];
  envelopes: readonly EnvelopePlace[];
  look: FundingLook;
};

/**
 * What each envelope is for, with the same tag in front that hangs from the
 * credits earmarked for it.
 */
export function FundingRequestLabels({
  requests,
  envelopes,
  look,
}: Readonly<Props>): ReactNode {
  const slots = useFundingLabelSlots({
    size: { step: "xs", usual: 12 },
    rooms: requests.map(({ label }, index) => {
      const { x, width } = envelopes[index];
      return {
        slotId: `requests.${index}.label`,
        fieldPath: ["requests", index, "label"],
        text: label,
        x: x + PLACE.wordsX,
        anchor: "start",
        width: width - PLACE.wordsX,
        maxLines: 3,
        top: PLACE.top,
        bottom: PLACE.bottom,
      };
    }),
  });
  return requests.map(({ id }, index) => {
    return (
      <g key={id}>
        <RequestLabelTag
          requestId={id}
          index={index}
          x={envelopes[index].x + PLACE.tagX}
          middle={getFirstLineMiddle(slots[index])}
          look={look}
        />
        <FundingLabel slot={slots[index]} />
      </g>
    );
  });
}
