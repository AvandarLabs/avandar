import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

function _getLabels(input: Input) {
  return [
    [
      ["boundary", "slopeLabel"],
      input.boundary.slopeLabel,
      45,
      32,
      415,
      undefined,
    ],
    [
      ["boundary", "periodLabel"],
      input.boundary.periodLabel,
      500,
      32,
      415,
      undefined,
    ],
    [
      ["decision", "actorLabel"],
      input.decision.actorLabel,
      45,
      78,
      415,
      undefined,
    ],
    [
      ["decision", "actionLabel"],
      input.decision.actionLabel,
      500,
      78,
      415,
      undefined,
    ],
    [["intervention", "label"], input.intervention.label, 365, 430, 540, 2],
    [["copy", "boundary"], input.copy.boundary, 710, 240, 200, 3],
  ] as const;
}

function _getLabelFit(fieldPath: readonly [string, string]) {
  return { fieldPath, slotId: fieldPath.join(".") };
}

/**
 * Slope context and intervention captions remain outside the transport path.
 */
export function ContourLabels({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      {_getLabels(input).map(([fieldPath, text, x, y, width, lines]) => {
        const fit = _getLabelFit(fieldPath);
        return (
          <SceneLabel key={fit.slotId} {...{ text, x, y, width, lines, fit }} />
        );
      })}
    </g>
  );
}
