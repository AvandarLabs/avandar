import { FitText } from "../../primitives/FitText/FitText";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CAPABILITY_FOCUS_CORNER,
  getCapabilityColumnFocusBox,
} from "./getCapabilityColumnFocusBox";
import { getFocusStrokeWidth } from "./getFocusStrokeWidth";
import { useGridStrokeWidth } from "./useGridStrokeWidth";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type Props = {
  option: Input["options"][number];
  index: number;
  columnWidth: number;
  height: number;
  isFocused: boolean;
};
type FocusContainerOptions = Pick<Props, "columnWidth" | "height"> & {
  x: number;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};
function _getFocusContainer({
  x,
  columnWidth,
  height,
  scales,
  tokens,
}: Readonly<FocusContainerOptions>): TextFitContainer {
  const box = getCapabilityColumnFocusBox({
    x,
    width: columnWidth,
    tableHeight: height,
    radius: scales.corner(CAPABILITY_FOCUS_CORNER),
  });
  return {
    left: box.x,
    top: box.y,
    width: box.width,
    height: box.height,
    radius: box.rx,
    stroke: getFocusStrokeWidth({ scales, stroke: tokens.stroke }) / 2,
  };
}

/** One option heading aligns with its table column. */
export function CapabilityColumn({
  option,
  index,
  columnWidth,
  height,
  isFocused,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const gridStrokeWidth = useGridStrokeWidth();
  const x = 302 + columnWidth * index;
  const container = isFocused
    ? _getFocusContainer({ x, columnWidth, height, scales, tokens })
    : undefined;
  const fit = {
    slotId: `options.${option.id}.label`,
    fieldPath: ["options", index, "label"],
    container,
  };
  return (
    <g aria-label={option.label}>
      <FitText
        fit={fit}
        text={option.label}
        x={x + columnWidth / 2}
        y={108}
        width={columnWidth - 24}
        fontSize={18}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
        anchor="middle"
      />
      <SteadyShape
        shape={{ kind: "line", x1: x, x2: x, y1: 176, y2: 176 + height }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={gridStrokeWidth}
      />
    </g>
  );
}
