import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARKER_Y, MAX_MARKER_STROKE } from "../selectionLayout";
import { RejectionMark } from "./RejectionMark";
import type { Input } from "../RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  rejectionMark: Input["rejectionMark"];
  isReplacement: boolean;
  /** How far the selected look has come in, 0 before the option is seated. */
  selectedOpacity: number;
};

const MARKER = { kind: "circle", cx: 0, cy: MARKER_Y, r: 9 } as const;
const [TOP, BOTTOM] = [MARKER_Y - 12, MARKER_Y + 13];
const BRACKETS = `M-22 ${TOP} H-30 V${BOTTOM} H-22 M22 ${TOP} H30 V${BOTTOM} H22`;

/**
 * An option's round marker. The rejection goes through the marker and never
 * through words. A seated replacement gets the accent and brackets.
 */
export function SelectionMarker({
  frame,
  accent,
  rejectionMark,
  isReplacement,
  selectedOpacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = {
    profile: tokens.sketch.shape,
    strokeWidth: Math.min(
      MAX_MARKER_STROKE,
      scales.stroke(tokens.stroke.default),
    ),
  };
  return (
    <g data-selection-marker={isReplacement ? "replacement" : "rejected"}>
      <SteadyShape {...line} shape={MARKER} stroke={tokens.color.inactive} />
      {isReplacement ? null : (
        <RejectionMark frame={frame} rejectionMark={rejectionMark} />
      )}
      {selectedOpacity > 0 ? (
        <g opacity={selectedOpacity}>
          <SteadyShape {...line} shape={MARKER} stroke={accent} />
          <SteadyShape
            {...line}
            shape={{ kind: "path", d: BRACKETS }}
            stroke={accent}
          />
        </g>
      ) : null}
    </g>
  );
}
