import { ReservedTitleLane } from "./ReservedTitleLane";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

/**
 * The theme of a scene's beats, or of an object that follows their diagrams. A
 * diagram paints over whatever title its area reaches. Where a transition
 * moves only the diagrams under a title that stands still, a theme that places
 * them higher than the title ends has them start right below it instead. Any
 * other scene, and a theme with room for the title, is drawn as it is. Each
 * scope takes a single child, so that it leaves React's generated ids alone.
 */
export function TitleLaneScope({
  plan,
  children,
}: Readonly<{ plan: ContinuityPlan; children: ReactNode }>): ReactNode {
  const hasTitleLane = plan.beats.some(({ transition }) => {
    return transition.scope === "body";
  });
  return hasTitleLane ? (
    <ReservedTitleLane>{children}</ReservedTitleLane>
  ) : (
    children
  );
}
