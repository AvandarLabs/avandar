import { TAG_MIDDLE } from "./requestTag.constants";
import { RequestTagNumber } from "./RequestTagNumber";
import { useRequestTag } from "./useRequestTag";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { ReactNode } from "react";

/** The tag is this much larger than the ones on credits. */
const SCALE = 1.5;

type Props = {
  requestId: string;
  /** The place of the request in the input, from 0. */
  index: number;
  /** The middle of the tag. */
  x: number;
  middle: number;
  look: FundingLook;
};

/** The tag of a request in front of its label, as on its earmarked credits. */
export function RequestLabelTag({
  requestId,
  index,
  x,
  middle,
  look,
}: Readonly<Props>): ReactNode {
  const { path } = useRequestTag();
  const y = middle - TAG_MIDDLE * SCALE;
  return (
    <g>
      <g
        data-request-tag={requestId}
        transform={`translate(${x} ${y}) scale(${SCALE})`}
      >
        <path d={path} fill={look.tag} />
      </g>
      <g transform={`translate(${x} ${y})`}>
        <RequestTagNumber
          requestNumber={index + 1}
          scale={SCALE}
          offset={{ x, y }}
          color={look.tagNumber}
          fit={{
            slotId: `requests.${index}.ordinal`,
            fieldPath: ["requests", index],
          }}
        />
      </g>
    </g>
  );
}
