import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedLabelLayout } from "../../../primitives/LabelInRoom/getPaintedLabelLayout";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useQuietInk } from "../../../primitives/useQuietInk";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RETURN_PLACES } from "../returnPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = {
  activity: Input["returnActivities"][number];
  index: number;
  kindLabel: string;
  type: RoomyType;
};

const { task } = RETURN_PLACES;
const NAME = { y: 418, width: 178, maxLines: 5 };
const LOWEST = 570;
/** From the last line of the name to what kind of task it is, in type sizes. */
const STEP = 1.6;

/** What a task is called and what kind of task it is, under its card. */
export function TaskLabel({
  activity,
  index,
  kindLabel,
  type: { drop, fontSize },
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const line = {
    ...{ ...NAME, fontSize },
    x: task.x + index * task.step - task.width / 2,
    bottom: LOWEST,
  };
  const y = NAME.y + drop;
  const layout = getPaintedLabelLayout({
    ...{ ...line, role, y },
    text: activity.label,
  });
  const kindY =
    y + (layout ? getLastBaselineRise(layout) : 0) + STEP * fontSize;
  return (
    <>
      <LabelInRoom
        {...{ ...line, y }}
        text={activity.label}
        fit={{
          slotId: `returnActivities.${index}.label`,
          fieldPath: ["returnActivities", index, "label"],
        }}
      />
      <LabelInRoom
        {...line}
        y={kindY}
        text={kindLabel}
        color={useQuietInk()}
        fit={{
          slotId: `returnActivities.${index}.kind`,
          fieldPath: ["activityLabels", activity.kind],
        }}
      />
    </>
  );
}
