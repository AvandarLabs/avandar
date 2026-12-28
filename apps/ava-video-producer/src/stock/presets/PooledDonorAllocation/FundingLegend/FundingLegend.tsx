import { FundingLabel } from "../FundingText/FundingLabel";
import { getFirstLineMiddle } from "../FundingText/getFirstLineMiddle";
import { useFundingLabelSlots } from "../FundingText/useFundingLabelSlots";
import { LegendSample, type LegendKind } from "./LegendSample";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

const ENTRIES: Array<{ kind: LegendKind; field: keyof Input["labels"] }> = [
  { kind: "credit", field: "unit" },
  { kind: "earmarked", field: "earmarked" },
  { kind: "flexible", field: "flexible" },
  { kind: "allocated", field: "allocated" },
];
/** Four equal columns along the bottom of the stage. */
const ROW = { left: 40, pitch: 224, top: 551, bottom: 594 };
/** The middle of a sample and the words after it, from a column's start. */
const COLUMN = { sampleX: 11, wordsX: 28, width: 188 };

type Props = { labels: Input["labels"]; look: FundingLook };

/** What a credit, its tag, its diamond and a filled envelope stand for. */
export function FundingLegend({ labels, look }: Readonly<Props>): ReactNode {
  const slots = useFundingLabelSlots({
    size: { step: "xs", usual: 12 },
    rooms: ENTRIES.map(({ field }, index) => {
      return {
        slotId: `labels.${field}`,
        fieldPath: ["labels", field],
        text: labels[field],
        x: ROW.left + index * ROW.pitch + COLUMN.wordsX,
        anchor: "start",
        width: COLUMN.width,
        maxLines: 3,
        top: ROW.top,
        bottom: ROW.bottom,
      };
    }),
  });
  return ENTRIES.map(({ kind }, index) => {
    const slot = slots[index];
    return (
      <g key={kind}>
        <LegendSample
          kind={kind}
          x={ROW.left + index * ROW.pitch + COLUMN.sampleX}
          y={getFirstLineMiddle(slot)}
          look={look}
        />
        <FundingLabel slot={slot} />
      </g>
    );
  });
}
