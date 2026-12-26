import { propEq } from "@avandar/utils";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RETURN_PLACES } from "../returnPlaces.constants";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = { index: number; input: Input };

const { sheet, task } = RETURN_PLACES;
/** Each leader has its own lane under the desk, and its own end. */
const LANE = { y: 291, step: 6 };
const END_STEP = 10;

/** The line from a review to the sheet it goes back to. New work has none. */
export function TaskLeader({
  index,
  input: { priorWork, returnActivities },
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { id, kind, priorWorkId } = returnActivities[index];
  if (kind !== "review") {
    return null;
  }
  const reviews = returnActivities.filter((activity) => {
    return activity.kind === "review" && activity.priorWorkId === priorWorkId;
  });
  const order = reviews.indexOf(returnActivities[index]);
  const sheetIndex = priorWork.findIndex(propEq("id", priorWorkId));
  const startX = task.x + index * task.step;
  const endX =
    sheet.x +
    sheetIndex * sheet.step +
    (order - (reviews.length - 1) / 2) * END_STEP;
  const top = task.y - task.height / 2;
  const bottom = sheet.y + sheet.height / 2;
  return (
    <g data-review-target={priorWorkId} data-from={id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${startX} ${top} V${LANE.y + index * LANE.step} H${endX} V${bottom}`,
        }}
        profile={sketch.shape}
        stroke={color.accentAlt}
        strokeWidth={strokeWidth}
        strokeDasharray={atomic.dash.short.join(" ")}
      />
    </g>
  );
}
