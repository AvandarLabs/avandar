import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPresenceWindowIntersection } from "./getPresenceWindowIntersection";
import { OverlapCount } from "./OverlapCount";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ContactWindowOverlap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
const LEDGER_BUCKETS = ["overlap", "none", "unknown"] as const;

function _getBucketCounts(input: Readonly<Input>) {
  return input.records.reduce(
    (counts, record) => {
      const { state } = getPresenceWindowIntersection(
        record,
        input.investigationWindow,
      );
      return { ...counts, [state]: counts[state] + 1 };
    },
    { overlap: 0, none: 0, unknown: 0 },
  );
}

/**
 * Review candidates, nonintersections and unknown people partition the input.
 */
export function OverlapLedger({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const counts = _getBucketCounts(input);
  return (
    <g opacity={motion.ramp(frame, 116, motion.scale(10))}>
      {LEDGER_BUCKETS.map((bucket, index) => {
        return (
          <g key={bucket}>
            <SceneLabel
              text={input.copy[bucket]}
              fieldPath={["copy", bucket]}
              x={32 + index * 305}
              y={520}
              width={280}
              lines={3}
            />
            {input.showOverlapFractions ? (
              <OverlapCount
                index={index}
                count={counts[bucket]}
                total={input.records.length}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
