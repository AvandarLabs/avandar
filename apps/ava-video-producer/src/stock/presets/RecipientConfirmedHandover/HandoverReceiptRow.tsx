import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getHandoverPositionFromInputAndFrame } from "./getHandoverPositionFromInputAndFrame";
import { HandoverCheckedLabel } from "./HandoverCheckedLabel";
import { HandoverCheckedRawText } from "./HandoverCheckedRawText";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string; index: number };

type CountReceivedOptions = Pick<Props, "input" | "frame" | "index"> & {
  motion: VideoMotion;
};

function _countReceivedUnits({
  input,
  frame,
  index,
  motion,
}: Readonly<CountReceivedOptions>): number {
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
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const content = input.contents[index];
  const received = _countReceivedUnits({ input, frame, index, motion });
  return (
    <g data-receipt={content.id} data-selected={received}>
      <HandoverCheckedLabel slotId={`receipt.rows.${index}.label`} />
      <HandoverCheckedRawText
        slotId={`receipt.rows.${index}.received`}
        text={String(received)}
        fill={accent}
      >
        <text
          x={908}
          y={224 + index * 80}
          textAnchor="end"
          fontSize={tokens.text.graphic.secondary.fontSize}
          fontFamily={tokens.text.graphic.secondary.fontFamily}
          fontWeight={tokens.text.graphic.secondary.fontWeight}
          fill={accent}
        >
          {received}
        </text>
      </HandoverCheckedRawText>
    </g>
  );
}
