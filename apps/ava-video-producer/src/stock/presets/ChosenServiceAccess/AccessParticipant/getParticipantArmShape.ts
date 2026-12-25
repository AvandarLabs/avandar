import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { ServicePlace } from "../getServiceAccessLayout/getServiceAccessLayout";

/** An arm of the participant without the shoulder that both arms start at. */
export type ParticipantArmPose = {
  hand: ServicePlace;
  /**
   * How far the elbow is off the straight way to the hand, for the length of
   * that way. It hangs under it above zero, and stands out over it below zero.
   */
  bend: number;
};

/** An arm of the participant, from the shoulder over the elbow to the hand. */
export function getParticipantArmShape({
  shoulder,
  arm: { hand, bend },
}: Readonly<{
  shoulder: ServicePlace;
  arm: ParticipantArmPose;
}>): SketchShape {
  const reach = { x: hand.x - shoulder.x, y: hand.y - shoulder.y };
  const side = Math.sign(reach.x);
  const elbow = {
    x: shoulder.x + reach.x / 2 - side * bend * reach.y,
    y: shoulder.y + reach.y / 2 + side * bend * reach.x,
  };
  return {
    kind: "path",
    d: `M${shoulder.x} ${shoulder.y} L${elbow.x} ${elbow.y} L${hand.x} ${hand.y}`,
  };
}
