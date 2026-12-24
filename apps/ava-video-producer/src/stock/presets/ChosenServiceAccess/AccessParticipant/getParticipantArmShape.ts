import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { ServicePlace } from "../getServiceAccessLayout/getServiceAccessLayout";

/** How far an elbow hangs under the hand. */
const ELBOW_DROP = 6;

/** An arm of the participant, from the shoulder over the elbow to the hand. */
export function getParticipantArmShape({
  shoulder,
  hand,
}: Readonly<{ shoulder: ServicePlace; hand: ServicePlace }>): SketchShape {
  const elbowX = (shoulder.x + hand.x) / 2;
  return {
    kind: "path",
    d: `M${shoulder.x} ${shoulder.y} L${elbowX} ${hand.y + ELBOW_DROP} L${hand.x} ${hand.y}`,
  };
}
