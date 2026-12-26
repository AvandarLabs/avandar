import { ComparisonStroke } from "./ComparisonStroke";
import { ComparisonTagsShared } from "./ComparisonTagsShared";
import { DocumentComparisonValue } from "./DocumentComparisonValue";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

const VALUE_SITES = [
  ["saved", "header", 416],
  ["current", "header", 416],
  ["saved", "fingerprint", 450],
  ["current", "fingerprint", 450],
] as const;

/** Header and fingerprint tags have independent, exact comparison strokes. */
export function ComparisonTags({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {VALUE_SITES.map(([side, field, y]) => {
        return (
          <DocumentComparisonValue
            key={`${side}.${field}`}
            {...{ input, side, field, y }}
          />
        );
      })}
      <ComparisonStroke
        y={ComparisonTagsShared.headerY}
        isMatch={input.saved.header === input.current.header}
        frame={frame}
        at={51}
        accent={accent}
      />
      <ComparisonStroke
        y={ComparisonTagsShared.fingerprintY}
        isMatch={input.saved.fingerprint === input.current.fingerprint}
        frame={frame}
        at={78}
        accent={accent}
      />
    </g>
  );
}
