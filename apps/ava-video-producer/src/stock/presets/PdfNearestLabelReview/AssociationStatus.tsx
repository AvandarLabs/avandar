import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getAssociationFromInput } from "./getAssociationFromInput";
import { ambiguityMessage } from "./PdfNearestLabelReview.controls";
import { RATIO_CUE, VERDICT_CUE } from "./reviewCues.constants";
import { PAGE } from "./reviewLayout.constants";
import { ReviewNumber } from "./ReviewNumber";
import { useNumberSize } from "./useNumberSize";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

const COLUMN = { x: PAGE.x, width: PAGE.width, maxLines: 1 };
/** Under the page: what is compared, the number and what it means. */
const CAPTION = { ...COLUMN, text: "Distance ratio", y: 496, bottom: 501 };
const RATIO_BASELINE = 532;
const VERDICT = {
  ...COLUMN,
  text: ambiguityMessage.message,
  y: 570,
  bottom: 588,
};

/** How near the runner-up is, and whether that is too close to call. */
export function AssociationStatus({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  const { ratio, isAmbiguous } = getAssociationFromInput(input);
  const text = `≈ ${ratio.toPrecision(3)}`;
  const fontSize = useNumberSize({ texts: [text], width: COLUMN.width });
  const caption = useRoomyType({ step: "xs", rooms: [CAPTION] });
  const verdict = useRoomyType({ step: "xl", rooms: [VERDICT] });
  return (
    <>
      {input.showDistanceValues ? (
        <CueFadeIn frame={frame} {...RATIO_CUE} data-ratio-value="true">
          <RoomyLabel
            {...CAPTION}
            type={caption}
            fit={{
              slotId: "status.ratioLabel",
              fieldPath: ["showDistanceValues"],
            }}
          />
          <ReviewNumber
            {...{ text, fontSize }}
            x={COLUMN.x}
            y={RATIO_BASELINE}
            width={COLUMN.width}
            fit={{ slotId: "status.ratio", fieldPath: ["labels"] }}
          />
        </CueFadeIn>
      ) : undefined}
      {isAmbiguous && frame >= VERDICT_CUE ? (
        <RoomyLabel
          {...VERDICT}
          type={verdict}
          fit={{ slotId: "status.ambiguity", fieldPath: ["labels"] }}
        />
      ) : undefined}
    </>
  );
}
