import { FundingLabel } from "../FundingText/FundingLabel";
import { getFirstLineMiddle } from "../FundingText/getFirstLineMiddle";
import { useFundingLabelSlots } from "../FundingText/useFundingLabelSlots";
import { PoolBalance } from "./PoolBalance";
import { PoolOutline } from "./PoolOutline";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

/** The count starts where the name of the pool does. */
const COUNT_X = 52;
/** The name of the pool, and the words after the count. */
const NAME = { x: COUNT_X, width: 184, top: 235, bottom: 287 };
const BALANCE = { x: 96, width: 140, top: 297, bottom: 349 };

type Props = {
  labels: Input["labels"];
  numRemaining: number;
  numCredits: number;
  hasTotals: boolean;
  look: FundingLook;
};

/**
 * The shared pool. Its words and its count stand in a part of their own, next
 * to the open part that the credits drop into.
 */
export function FundingPool({
  labels,
  numRemaining,
  numCredits,
  hasTotals,
  look,
}: Readonly<Props>): ReactNode {
  const shared = { anchor: "start", maxLines: 4 } as const;
  const [name, balance] = useFundingLabelSlots({
    size: { step: "xs", usual: 12 },
    rooms: [
      {
        ...{ ...shared, ...NAME, text: labels.pool },
        slotId: "labels.pool",
        fieldPath: ["labels", "pool"],
      },
      {
        ...{ ...shared, ...BALANCE, text: labels.remaining },
        slotId: "labels.remaining",
        fieldPath: ["labels", "remaining"],
      },
    ],
  });
  return (
    <g>
      <PoolOutline look={look} />
      <FundingLabel slot={name} />
      <FundingLabel slot={balance} />
      {hasTotals ? (
        <PoolBalance
          {...{ numRemaining, numCredits }}
          x={COUNT_X}
          middle={getFirstLineMiddle(balance)}
          color={look.poolCount}
        />
      ) : undefined}
    </g>
  );
}
