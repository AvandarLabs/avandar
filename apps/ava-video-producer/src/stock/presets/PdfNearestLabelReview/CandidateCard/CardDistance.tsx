import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getAssociationFromInput } from "../getAssociationFromInput";
import { DISTANCE_CUE } from "../reviewCues.constants";
import { getCardBox } from "../reviewLayout.constants";
import { ReviewNumber } from "../ReviewNumber";
import { NAME_ROOM } from "../useNameType";
import { useNumberSize } from "../useNumberSize";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** From the left side of a card to its words. */
export const CARD_TEXT_INDENT = 54;
/** From the top of a card to the baseline of its distance. */
const BASELINE = 80;

/** The distance of a name from the figure, in the units of the page. */
export function CardDistance({
  input,
  index,
  frame,
}: Readonly<{ input: Input; index: number; frame: number }>): ReactNode {
  const texts = getAssociationFromInput(input).distances.map((distance) => {
    return `≈ ${distance.toPrecision(3)}`;
  });
  const { width } = NAME_ROOM;
  const fontSize = useNumberSize({ texts, width });
  const { x, y } = getCardBox(index);
  return input.showDistanceValues ? (
    <CueFadeIn
      frame={frame}
      {...DISTANCE_CUE}
      data-distance-value={input.labels[index].id}
    >
      <ReviewNumber
        {...{ width, fontSize }}
        text={texts[index]}
        x={x + CARD_TEXT_INDENT}
        y={y + BASELINE}
        card="elevated"
        fit={{
          slotId: `labels.${index}.distance`,
          fieldPath: ["labels", index],
        }}
      />
    </CueFadeIn>
  ) : null;
}
