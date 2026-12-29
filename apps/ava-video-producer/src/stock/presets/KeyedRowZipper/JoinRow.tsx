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
function _createRowContainer({
  x,
  y,
  height,
  radius,
}: Readonly<{ x: number; y: number; height: number; radius: number }>) {
  return { left: x, top: y, width: 416, height, radius, stroke: 0.5 };
}

function useJoinRowPresentation({
  input,
  frame,
  side,
  row,
  index,
}: Readonly<Props>) {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const pose = getJoinRowLayoutFromInputAndFrame({
    input,
    frame,
    side,
    row,
    index,
    motion,
  });
  const source =
    side === "left" ? ("leftRows" as const) : ("rightRows" as const);
  const container = _createRowContainer({
    x: pose.x,
    y: pose.y,
    height: pose.height,
    radius: scales.corner(tokens.corner.chip),
  });
  const hasPartner = input.rightRows.some(propEq("key", row.key));
  const visibility = getJoinRowVisibility({
    input,
    side,
    isContext: pose.isContext,
    progress: pose.progress,
    hasPartner,
  });
  return {
    ...pose,
    source,
    container,
    visibility,
    scales,
    tokens,
  };
}

/**
 * One source row retains its original data while joining or entering context.
 */
export function JoinRow(props: Readonly<Props>): ReactNode {
  const { input, accent, side, row, index } = props;
  const {
    x,
    y,
    height,
    isContext,
    progress,
    source,
    container,
    visibility,
    scales,
    tokens,
  } = useJoinRowPresentation(props);
  if (visibility.isHidden) {
    return undefined;
  }
  return (
    <g opacity={visibility.opacity}>
      <JoinRowSurface
        {...{ side, isContext, row, x, y, height, scales, tokens }}
        accent={accent}
      />
      {visibility.showKey ? (
        <JoinKeyCell
          value={row.key}
          {...{ x, y, side, accent, source, index }}
        />
      ) : undefined}
      <JoinRowLiteralValue
        {...{ row, x, y, isContext, source, index, container }}
      />
      <JoinRowMissingPartner
        {...{ visibility, row, y, input, progress, index }}
      />
    </g>
  );
}
