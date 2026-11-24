import { useContext } from "react";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { ComparisonTags } from "./ComparisonTags/ComparisonTags";
import { ReviewLatch } from "./ReviewLatch/ReviewLatch";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Exact strings determine matching independently of the detector's ordinal. */
export function ContentComparison({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const headerMatch = input.saved.header === input.current.header,
    fingerprintMatch = input.saved.fingerprint === input.current.fingerprint;
  const matched = headerMatch && fingerprintMatch;
  return (
    <g
      data-header-match={headerMatch}
      data-fingerprint-match={fingerprintMatch}
      data-outcome={matched ? "matched" : "review"}
    >
      <ComparisonTags input={input} frame={frame} accent={accent} />
      <ReviewLatch
        input={input}
        frame={frame}
        accent={accent}
        matched={matched}
      />
      <CheckedLabels slots={slots} ids={["saved.page"]} />
      {input.showDetectorOrdinal ? (
        <CheckedLabels slots={slots} ids={["current.detectorOrdinal"]} />
      ) : undefined}
    </g>
  );
}
