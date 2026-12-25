import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PaperNumber } from "../PaperNumber";
import { RETURN_PLACES } from "../returnPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  activity: Input["returnActivities"][number];
  index: number;
  type: RoomyType;
  x: number;
  y: number;
};

const { width, height } = RETURN_PLACES.task;
const CARD = { x: -width / 2, y: -height / 2, width, height };
/** The number stands this far under the middle of the card. */
const NUMBER_DEPTH = 18;
/** An arrow that turns back for a review, a fresh stroke for new work. */
const SIGNS = {
  review: "M-10 3 Q-14 -11 0 -11 Q14 -11 10 3 M4 -2 L10 4 L15 -3",
  new: "M-11 -8 L-3 1 L4 -8 L12 1",
};

/** One task on its card, in the teacher's hand or on the table. */
export function TaskCard({
  accent,
  activity: { id, kind },
  index,
  type,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isNew = kind === "new";
  return (
    <>
      <g
        data-activity-object={id}
        data-new-activity={isNew ? "true" : undefined}
        transform={`translate(${x} ${y})`}
      >
        <SteadyRect
          {...CARD}
          rx={scales.corner(corner.cell)}
          fill={color.surface}
          stroke={color.highlight}
          strokeWidth={useCappedStroke("hairline")}
        />
        <SteadyShape
          shape={{ kind: "path", d: SIGNS[kind] }}
          profile={sketch.shape}
          stroke={isNew ? color.highlight : accent}
          strokeWidth={useCappedStroke("default")}
        />
      </g>
      <PaperNumber
        {...{ index, x, type }}
        y={y + NUMBER_DEPTH}
        card="surface"
        fit={{
          slotId: `returnActivities.${index}.number`,
          fieldPath: ["returnActivities", index],
        }}
      />
    </>
  );
}
