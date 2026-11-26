import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OverlapCheckedRawText } from "./OverlapCheckedRawText";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ContactWindowOverlap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

const LEDGER_INDICES = [0, 1, 2] as const;

/**
 * Review candidates, nonintersections and unknown people partition the input.
 */
export function OverlapLedger({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.ramp(frame, 116, motion.scale(10))}>
      {LEDGER_INDICES.map((index) => {
        return (
          <g key={index}>
            <SceneLabel slotId={`ledger.${index}.label`} />
            {input.showOverlapFractions ? (
              <OverlapCheckedRawText
                slotId={`ledger.${index}.count`}
                roleName="body"
                overlapCountIndex={index}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
