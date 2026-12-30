import { FundingCount } from "../FundingText/FundingCount";
import type { ReactNode } from "react";

type Props = {
  numRemaining: number;
  /** All credits of the clip, which the widest count is made of. */
  numCredits: number;
  x: number;
  middle: number;
  color: string;
};

/** Counts the credits that are in the pool right now. */
export function PoolBalance({
  numRemaining,
  numCredits,
  ...place
}: Readonly<Props>): ReactNode {
  return (
    <FundingCount
      {...place}
      numCredits={numRemaining}
      anchor="start"
      data={{ "data-pool-balance": numRemaining }}
      fit={{
        slotId: "pool.remaining",
        fieldPath: ["contributions"],
        envelopeTexts: Array.from({ length: numCredits + 1 }, (_, count) => {
          return String(count);
        }),
      }}
    />
  );
}
