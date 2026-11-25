import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getJoinRowLayoutFromInputAndFrame } from "./getJoinRowLayoutFromInputAndFrame";
import { getJoinRowVisibility } from "./getJoinRowVisibility";
import { JoinKeyCell } from "./JoinKeyCell";
import { JoinRowLiteralValue } from "./JoinRowLiteralValue/JoinRowLiteralValue";
import { JoinRowMissingPartner } from "./JoinRowMissingPartner/JoinRowMissingPartner";
import { JoinRowSurface } from "./JoinRowSurface/JoinRowSurface";
import type { Input } from "./KeyedRowZipper.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  side: "left" | "right";
  row: Input["leftRows"][number];
  index: number;
};

function _getRowState(
  props: Readonly<Props>,
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>,
): {
  layout: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>;
  visibility: ReturnType<typeof getJoinRowVisibility>;
} {
  const { input, frame, side, row, index } = props;
  const layout = getJoinRowLayoutFromInputAndFrame({
    input,
    frame,
    side,
    row,
    index,
    motion,
  });
  const hasPartner = input.rightRows.some(propEq("key", row.key));
  const visibility = getJoinRowVisibility({
    input,
    side,
    isContext: layout.isContext,
    progress: layout.progress,
    hasPartner,
  });
  return { layout, visibility };
}

/**
 * One source row retains its original data while joining or entering context.
 */
export function JoinRow(props: Readonly<Props>): ReactNode {
  const { input, accent, side, row, index } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { layout, visibility } = _getRowState(props, motion);
  if (visibility.isHidden) {
    return undefined;
  }
  return (
    <g opacity={visibility.opacity}>
      <JoinRowSurface side={side} row={row} layout={layout} accent={accent} />
      {visibility.showKey ? (
        <JoinKeyCell
          value={row.key}
          x={layout.x}
          y={layout.y}
          side={side}
          index={index}
          accent={accent}
        />
      ) : undefined}
      <JoinRowLiteralValue
        row={row}
        side={side}
        index={index}
        x={layout.x}
        y={layout.y}
        isContext={layout.isContext}
      />
      <JoinRowMissingPartner
        visibility={visibility}
        row={row}
        index={index}
        y={layout.y}
        input={input}
        progress={layout.progress}
      />
    </g>
  );
}
