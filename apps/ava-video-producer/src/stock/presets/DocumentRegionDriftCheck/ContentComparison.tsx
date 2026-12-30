import { ComparisonRows } from "./ComparisonRows/ComparisonRows";
import { DetectorNumber } from "./DetectorNumber";
import { VerdictBlock } from "./VerdictBlock";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** Exact strings decide the verdict, whatever number the detector gave. */
export function ContentComparison({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const headerMatch = input.saved.header === input.current.header,
    fingerprintMatch = input.saved.fingerprint === input.current.fingerprint;
  const isMatched = headerMatch && fingerprintMatch;
  return (
    <g
      data-header-match={headerMatch}
      data-fingerprint-match={fingerprintMatch}
      data-outcome={isMatched ? "matched" : "review"}
    >
      <ComparisonRows {...{ input, frame, accent }} />
      <VerdictBlock {...{ input, frame, accent, isMatched }} />
      <DetectorNumber {...{ input, frame }} />
    </g>
  );
}
