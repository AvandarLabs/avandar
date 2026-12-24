import { FundingLabel } from "../FundingText/FundingLabel";
import { useFundingLabelSlots } from "../FundingText/useFundingLabelSlots";
import type { DonorColumn } from "../fundingPlan/getDonorColumnsFromInput";
import type { FundingLabelRoom } from "../FundingText/fundingLabel.types";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

const CAPTION = { x: 40, width: 880, top: 20, bottom: 58 };
/** Right over the trays, and narrower than a column by the clearance. */
const DONOR = { top: 62, bottom: 115, clearance: 14 };
/** Over the station of the coordinator, beside the pool. */
const COORDINATOR = { x: 902, width: 96, top: 210, bottom: 314 };

/** Each name over its tray, from the side that the donor stands at. */
function _getDonorRooms({
  contributions,
  columns,
}: Readonly<{
  contributions: Input["contributions"];
  columns: readonly DonorColumn[];
}>): FundingLabelRoom[] {
  return contributions.map(({ donorLabel }, index) => {
    const { left, right, side } = columns[index];
    return {
      slotId: `contributions.${index}.donorLabel`,
      fieldPath: ["contributions", index, "donorLabel"],
      text: donorLabel,
      x: side === 1 ? left : right,
      anchor: side === 1 ? "start" : "end",
      width: right - left - DONOR.clearance,
      maxLines: 3,
      top: DONOR.top,
      bottom: DONOR.bottom,
      side: "bottom",
    };
  });
}

type Props = {
  input: Input;
  columns: readonly DonorColumn[];
};

/** What the clip is about, and the names of everybody in it. */
export function FundingLabels({ input, columns }: Readonly<Props>): ReactNode {
  const [caption] = useFundingLabelSlots({
    size: { step: "md", usual: 16 },
    rooms: [
      {
        ...{ ...CAPTION, text: input.scenarioCaption, maxLines: 2 },
        slotId: "scenarioCaption",
        fieldPath: ["scenarioCaption"],
        anchor: "start",
      },
    ],
  });
  const donors = useFundingLabelSlots({
    size: { step: "xs", usual: 12 },
    rooms: _getDonorRooms({ contributions: input.contributions, columns }),
  });
  const [coordinator] = useFundingLabelSlots({
    size: { step: "xs", usual: 12 },
    rooms: [
      {
        ...{ ...COORDINATOR, text: input.labels.coordinator, maxLines: 7 },
        slotId: "labels.coordinator",
        fieldPath: ["labels", "coordinator"],
        anchor: "middle",
        side: "bottom",
      },
    ],
  });
  return [caption, ...donors, coordinator].map((slot) => {
    return <FundingLabel key={slot.slotId} slot={slot} />;
  });
}
