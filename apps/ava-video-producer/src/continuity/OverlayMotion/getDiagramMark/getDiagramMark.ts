import { getOverlayPose } from "../../../motion-components/getOverlayPose";
import { getStillFades } from "../getStillFades";
import { getStillOpacity } from "../getStillOpacity/getStillOpacity";
import type {
  ContinuityAnchor,
  ContinuityBeat,
} from "../../continuitySchema/continuitySchema";

type Content = Extract<ContinuityBeat["content"], { kind: "composite" }>;
type Diagram = Content["diagrams"][number];
/** What a composite beat marks in the product on one frame. */
export type DiagramMark = {
  /** The diagram that asks for it. It may not have arrived yet. */
  diagram: Diagram;
  /** The measured control or group. */
  source: ContinuityAnchor;
  opacity: number;
};

function _getOpacity({
  diagram,
  source,
  frame,
}: Readonly<{
  diagram: Diagram;
  source: ContinuityAnchor;
  frame: number;
}>): number {
  const { overlay, pose, focusAt } = diagram;
  if (pose !== "still" && focusAt === undefined) {
    return getOverlayPose({ frame, cue: overlay, source }).opacity;
  }
  const { fadeFrames } = overlay;
  return getStillOpacity({
    frame,
    at: focusAt ?? overlay.at,
    until: overlay.until,
    ...(pose === "still"
      ? getStillFades(overlay)
      : getStillFades({ entryFrames: fadeFrames, exitFrames: fadeFrames })),
  });
}

/**
 * The control a composite beat marks on a frame, or undefined while it marks
 * nothing. `DiagramConnector` draws the beat's treatment around it.
 */
export function getDiagramMark({
  content,
  frame,
}: Readonly<{
  content: Content;
  frame: number;
}>): DiagramMark | undefined {
  const diagram = content.diagrams.find(({ overlay, source, focusAt }) => {
    return (
      source !== null &&
      frame >= (focusAt ?? overlay.at) &&
      frame < overlay.until
    );
  });
  if (!diagram) {
    return undefined;
  }
  const source = diagram.source ?? content.source;
  return {
    diagram,
    source,
    opacity: _getOpacity({ diagram, source, frame }),
  };
}
