import { useContext } from "react";
import { CheckedLabels } from "../../../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../../../primitives/StockTextSlotsContext";
import type { Input } from "../../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; matched: boolean; closure: number };
/** Displays the matched or review state as the latch closes. */
export function DocumentReviewStatus({
  matched,
  closure,
}: Readonly<Props>): ReactNode {
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  return (
    <>
      <g opacity={closure}>
        <CheckedLabels
          slots={slots}
          ids={[matched ? "labels.matched" : "labels.review"]}
        />
      </g>
    </>
  );
}
