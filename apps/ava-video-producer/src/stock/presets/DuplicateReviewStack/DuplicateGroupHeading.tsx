import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateGroupStatus } from "./DuplicateGroupStatus";
import { getDuplicateGroupPlaceFromProgress } from "./getDuplicateCardsFromProgress";
import { UncoveredPart } from "./UncoveredPart";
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
  const place = getDuplicateGroupPlaceFromProgress({ ...review, groupIndex });
  const { x, y, width } = place;
  const boxes = review.roles.flatMap(({ box }) => {
    return box ?? [];
  });
  const slotId = `groups.${groupIndex}.label`;
  return (
    <UncoveredPart
      id={`${review.id}-group-${groupIndex}`}
      bounds={{ x: x - 6, y: y - 74, width, height: 64 }}
      covers={[...boxes, ...review.cards]}
      radius={review.radius}
    >
      <SteadyShape
        shape={{ kind: "path", d: `M${x - 6} ${y - 65}v-8h${width}v8` }}
        profile={sketch.shape}
        stroke={color.line}
        opacity={place.frameOpacity}
      />
      <LabelInRoom
        fit={{ slotId, fieldPath: ["groups", groupIndex, "label"] }}
        text={review.input.groups[groupIndex].label}
        x={x}
        y={y - 50}
        width={416}
        fontSize={NAME_SIZE}
        maxLines={1}
        bottom={y - 42}
      />
      <DuplicateGroupStatus
        groupIndex={groupIndex}
        review={review}
        x={x}
        y={y - 22}
      />
    </UncoveredPart>
  );
}
