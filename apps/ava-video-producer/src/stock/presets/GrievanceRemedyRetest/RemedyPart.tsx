import { SketchedShape } from "../../primitives/SketchedShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { PartPose } from "./useRemedyScene";
import type { ReactNode } from "react";

type Props = {
  kind: Input["object"]["kind"];
  part: PartPose;
  /** From 0 to 1, for a bulb that is lit. */
  light: number;
};

/** The broken catch hangs from one screw. The new one stands straight. */
const CATCH = { old: "M-6 -9 L1 -5 L7 9 L0 5 Z", new: "M-5 -10 H5 V10 H-5 Z" };
/** A bulb with its cap, and the thread that is broken in the old one. */
const BULB = { cap: "M-4 -8 V-13 H4 V-8", radius: 9 };
const THREAD = { old: "M-4 2 L-1 -2 M2 3 L4 -1", new: "M-4 1 L0 -3 L4 1" };

/** How large the parts are beside people of this size. */
const SCALE = 1.35;

/** The part that the worker takes out, or the one they put in its place. */
export function RemedyPart({
  kind,
  part: { x, y, isNew },
  light,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const age = isNew ? "new" : "old";
  const ink = isNew ? color.accentAlt : color.highlight;
  const marks = isNew
    ? { "data-replacement-part": "worker" }
    : { "data-old-part": "broken" };
  const line = { profile: sketch.shape, stroke: ink, strokeWidth };
  return (
    <g {...marks} transform={`translate(${x} ${y}) scale(${SCALE})`}>
      {kind === "locker-latch" ? (
        <SketchedShape
          {...line}
          shape={{ kind: "path", d: CATCH[age] }}
          fill={isNew ? ink : color.surface}
        />
      ) : (
        <>
          <SketchedShape
            {...line}
            shape={{ kind: "circle", cx: 0, cy: 0, r: BULB.radius }}
            fill={light > 0 ? color.highlight : color.surface}
          />
          <SketchedShape
            {...line}
            shape={{ kind: "path", d: `${BULB.cap} ${THREAD[age]}` }}
            fill="none"
          />
        </>
      )}
    </g>
  );
}
