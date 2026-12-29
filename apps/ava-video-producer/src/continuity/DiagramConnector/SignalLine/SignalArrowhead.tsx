import { SketchedShape } from "../../../stock/primitives/SketchedShape";
import { getArrowhead } from "./getArrowhead";
import { writePathFromPoints } from "./writePathFromPoints";
import type { ResolvedSketchProfile } from "../../../videoTheme/videoTheme.types";
import type { LinePoint } from "./lineLengthHelpers/lineLengthHelpers";
import type { SignalPen } from "./useSignalPen";
import type { ReactNode } from "react";

type Props = {
  /** The part of the line that is drawn. Its last point is the tip. */
  line: readonly LinePoint[];
  pen: SignalPen;
  profile: ResolvedSketchProfile;
  /** The accent color, and the ground color around it. */
  ink: string;
  ground: string;
};

/** The arrowhead on the tip of a `SignalStroke`, with the line's own edge. */
export function SignalArrowhead({
  line,
  pen: { head, border },
  profile,
  ink,
  ground,
}: Readonly<Props>): ReactNode {
  const corners = getArrowhead({ line, ...head });
  const shape = {
    kind: "path",
    d: `${writePathFromPoints(corners)} Z`,
  } as const;
  return (
    <g data-arrowhead="true">
      <SketchedShape
        shape={shape}
        profile={profile}
        stroke={ground}
        strokeWidth={2 * border}
        strokeLinejoin="round"
      />
      <SketchedShape shape={shape} profile={profile} fill={ink} />
    </g>
  );
}
