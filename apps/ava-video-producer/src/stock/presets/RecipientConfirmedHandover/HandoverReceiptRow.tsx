import { propEq } from "@avandar/utils";
import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getHandoverPositionFromInputAndFrame } from "./getHandoverPositionFromInputAndFrame";
import { HandoverReceiptCount } from "./HandoverReceiptCount";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  index: number;
  container: TextFitContainer;
};
/** How many selected units of a good have completed their pull. */
function _countReceivedUnits({
  input,
  frame,
  index,
  motion,
}: Readonly<
  Pick<Props, "input" | "frame" | "index"> & { motion: VideoMotion }
>): number {
  return Array.from(
    { length: input.contents[index].selectedUnits },
    (_, unitIndex) => {
      return getHandoverPositionFromInputAndFrame({
        input,
        frame,
        contentIndex: index,
        unitIndex,
        motion,
      });
    },
  ).filter(propEq("travel", 1)).length;
}
/**
 * Receipt numbers count only the units that have completed their physical pull.
 */
export function HandoverReceiptRow({
  input,
  frame,
  accent,
  index,
  container,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const content = input.contents[index];
  const received = _countReceivedUnits({ input, frame, index, motion });
  return (
    <g data-receipt={content.id} data-selected={received}>
      <FitText
        fit={{
          slotId: `receipt.rows.${index}.label`,
          fieldPath: ["contents", index, "label"],
          container,
        }}
        text={content.label}
        x={718}
        y={180 + index * 80}
        width={190}
        fontSize={12}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
      <HandoverReceiptCount
        selectedUnits={content.selectedUnits}
        {...{ index, received, container, accent }}
      />
    </g>
  );
}
