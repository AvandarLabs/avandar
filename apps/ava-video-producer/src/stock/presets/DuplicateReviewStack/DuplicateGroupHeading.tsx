import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateGroupStatus } from "./DuplicateGroupStatus";
import { getDuplicateGroupPlace } from "./getDuplicateCardsFromProgress";
import { OneLineLabel } from "./OneLineLabel";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  groupIndex: number;
  review: DuplicateReview;
};

const NAME_SIZE = 14;

/** A group's frame and name over its cards, and what became of it. */
export function DuplicateGroupHeading({
  groupIndex,
  review,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { input } = review;
  const place = getDuplicateGroupPlace({ input, groupIndex });
  const { x, y, width } = place;
  const slotId = `groups.${groupIndex}.label`;
  return (
    <g>
      <SteadyShape
        shape={{ kind: "path", d: `M${x - 6} ${y - 65}v-8h${width}v8` }}
        profile={sketch.shape}
        stroke={color.line}
      />
      <OneLineLabel
        fit={{ slotId, fieldPath: ["groups", groupIndex, "label"] }}
        text={input.groups[groupIndex].label}
        x={x}
        y={y - 50}
        width={416}
        fontSize={NAME_SIZE}
      />
      <DuplicateGroupStatus
        groupIndex={groupIndex}
        review={review}
        place={place}
      />
    </g>
  );
}
