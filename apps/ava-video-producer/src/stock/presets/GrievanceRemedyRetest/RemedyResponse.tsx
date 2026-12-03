import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GrievanceCheckedLabel } from "./GrievanceCheckedLabel";
import { RemedyStageLabels } from "./RemedyStageLabels";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };

/** The participant response follows the test and independently owns closure. */
export function RemedyResponse({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const responseSlotId =
    frame < 120
      ? "labels.pending"
      : input.participantResponse === "accepted"
        ? "labels.accepted"
        : input.participantResponse === "not-accepted"
          ? "labels.notAccepted"
          : "labels.pending";
  const isClosed = frame >= 120 && input.participantResponse === "accepted";
  return (
    <g>
      <RemedyStageLabels frame={frame} input={input} />
      <GrievanceCheckedLabel slotId={responseSlotId} />
      <SketchedShape
        shape={{ kind: "circle", cx: 59, cy: 552, r: 10 }}
        profile={tokens.sketch.shape}
        data-response-marker="separate"
        fill={isClosed ? accent : "none"}
        stroke={isClosed ? accent : tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </g>
  );
}
