import { SketchedShape } from "../../../stock/primitives/SketchedShape";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { getSolidColor } from "../DiagramConnectorShared/getSolidColor";
import {
  getLineLength,
  getLineUntil,
} from "./lineLengthHelpers/lineLengthHelpers";
import { SignalArrowhead } from "./SignalArrowhead";
import { writePathFromPoints } from "./writePathFromPoints";
import type { LinePoint } from "./lineLengthHelpers/lineLengthHelpers";
import type { SignalPen } from "./useSignalPen";
import type { ReactNode } from "react";

type Props = {
  /** The part of the line that is drawn. Its last point is the tip. */
  line: readonly LinePoint[];
  pen: SignalPen;
  accent: string;
};

/**
 * The paint of a `SignalLine`: dashes and an arrowhead in the accent color on a
 * wider line in the ground color.
 */
export function SignalStroke({
  line,
  pen,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = useVideoTokens();
  // The line's points are already drawn by hand when the theme asks for it.
  const profile = { ...sketch.shape, roughness: 0 };
  const [ground, ink] = [color.ground, accent].map(getSolidColor);
  const { strokeWidth, border, dash, head } = pen;
  // The dashes stop under the arrowhead, so its point stays sharp.
  const length = getLineLength(line) - head.length / 2;
  const shape = {
    kind: "path",
    d: writePathFromPoints(getLineUntil({ line, length })),
  } as const;
  const stroke = { shape, profile, strokeLinejoin: "round" } as const;
  return (
    <>
      <SketchedShape
        {...stroke}
        stroke={ground}
        strokeWidth={strokeWidth + 2 * border}
      />
      <SketchedShape
        {...stroke}
        stroke={ink}
        strokeWidth={strokeWidth}
        strokeDasharray={dash.join(" ")}
      />
      <SignalArrowhead {...{ line, pen, profile, ink, ground }} />
    </>
  );
}
