import { FundingLabel } from "../FundingText/FundingLabel";
import { getFirstLineMiddle } from "../FundingText/getFirstLineMiddle";
import {
  useFundingLabelSlots,
  type FundingLabelType,
} from "../FundingText/useFundingLabelSlots";
import { RequestLabelTag } from "../RequestTag/RequestLabelTag";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { EnvelopePlace } from "../fundingPlan/getEnvelopesFromInput";
import type { FundingLabelRoom } from "../FundingText/fundingLabel.types";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

/** What the number on a tag counts. */
const WORD = {
  text: "Request",
  /** How wide it is in the widest font a theme may name, by type size. */
  width: 4.25,
  /** What it is held to. Fonts without measured letters are taken as wider. */
  room: 5.1,
};
/** The middle of a tag, from the end of the word and to the label. */
const TAG = { before: 12.5, after: 20 };
const ROW = { top: 506, bottom: 549.5 };

type Props = {
  requests: Input["requests"];
  envelopes: readonly EnvelopePlace[];
  look: FundingLook;
};

/** The word under each envelope and the label after it, for one type. */
function _getRooms({
  requests,
  envelopes,
  type: { fontSize, letterSpacing },
}: Readonly<
  Omit<Props, "look"> & { type: FundingLabelType }
>): FundingLabelRoom[] {
  const spacing = WORD.text.length * Math.max(0, letterSpacing);
  const labelStart = (WORD.width + spacing) * fontSize + TAG.before + TAG.after;
  const line = { ...ROW, anchor: "start" } as const;
  return requests.flatMap(({ label }, index) => {
    const { x, width } = envelopes[index];
    return [
      {
        ...{ ...line, x, text: WORD.text, maxLines: 1 },
        slotId: `requests.${index}.word`,
        fieldPath: ["requests", index],
        width: (WORD.room + spacing) * fontSize,
      },
      {
        ...{ ...line, x: x + labelStart, text: label, maxLines: 3 },
        slotId: `requests.${index}.label`,
        fieldPath: ["requests", index, "label"],
        width: width - labelStart,
      },
    ];
  });
}

/**
 * Which request each envelope is for. Its number is on the same tag that
 * hangs from the credits earmarked for it.
 */
export function FundingRequestLabels({
  requests,
  envelopes,
  look,
}: Readonly<Props>): ReactNode {
  const slots = useFundingLabelSlots({
    size: { step: "xs", usual: 12 },
    rooms: (type) => {
      return _getRooms({ requests, envelopes, type });
    },
  });
  return requests.map(({ id }, index) => {
    const [word, label] = slots.slice(2 * index);
    return (
      <g key={id}>
        <FundingLabel slot={word} />
        <RequestLabelTag
          requestId={id}
          index={index}
          x={label.x - TAG.after}
          middle={getFirstLineMiddle(label)}
          look={look}
        />
        <FundingLabel slot={label} />
      </g>
    );
  });
}
