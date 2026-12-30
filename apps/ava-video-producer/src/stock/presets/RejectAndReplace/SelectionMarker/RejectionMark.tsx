import { getCueOpacity } from "../../../primitives/getCueOpacity";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARKER_Y, MAX_MARKER_STROKE } from "../selectionLayout";
import { REJECTION_CUE, REJECTION_READ_BY } from "../selectionSchedule";
import type { Input } from "../RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = { frame: number; rejectionMark: Input["rejectionMark"] };

const MARKS = {
  cross: `M-9 ${MARKER_Y - 9} L9 ${MARKER_Y + 9} M9 ${MARKER_Y - 9} L-9 ${MARKER_Y + 9}`,
  strike: `M-12 ${MARKER_Y + 6} L12 ${MARKER_Y - 6}`,
};

/** A cross or a single strike through the rejected option's marker. */
export function RejectionMark({
  frame,
  rejectionMark,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (frame < REJECTION_CUE) {
    return null;
  }
  return (
    <g
      data-rejection-mark={rejectionMark}
      opacity={getCueOpacity({
        frame,
        cue: REJECTION_CUE,
        fullBy: REJECTION_READ_BY,
        step: reveal,
      })}
    >
      <SteadyShape
        shape={{ kind: "path", d: MARKS[rejectionMark] }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        strokeWidth={Math.min(
          MAX_MARKER_STROKE,
          scales.stroke(tokens.stroke.emphasis),
        )}
      />
    </g>
  );
}
