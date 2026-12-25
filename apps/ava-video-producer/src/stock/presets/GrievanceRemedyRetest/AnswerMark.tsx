import { SketchedShape } from "../../primitives/SketchedShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ANSWER } from "./remedyLayout.constants";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";

type Props = { response: Input["participantResponse"]; accent: string };

const { x, y } = ANSWER;
const RADIUS = 13;
const CHECK = `M${x - 6} ${y} L${x - 1.5} ${y + 5} L${x + 6} ${y - 5}`;
const CROSS = `M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}`;
const SQUARE = `M${x - 12} ${y - 12} H${x + 12} V${y + 12} H${x - 12} Z`;

/**
 * The shape before the resident's answer: a filled disc with a check mark for
 * accepted, a square with a cross for an open issue, and an empty ring while
 * there is no answer.
 */
export function AnswerMark({ response, accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const line = {
    profile: sketch.shape,
    strokeWidth: useCappedStroke("default"),
  };
  const isAccepted = response === "accepted";
  return (
    <g data-response-marker="separate">
      {response === "not-accepted" ? (
        <SketchedShape
          {...line}
          shape={{ kind: "path", d: `${SQUARE} ${CROSS}` }}
          fill="none"
          stroke={color.highlight}
        />
      ) : (
        <SketchedShape
          {...line}
          shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
          fill={isAccepted ? accent : "none"}
          stroke={isAccepted ? accent : quiet}
        />
      )}
      {isAccepted ? (
        <SketchedShape
          {...line}
          shape={{ kind: "path", d: CHECK }}
          fill="none"
          stroke={color.ground}
        />
      ) : undefined}
    </g>
  );
}
