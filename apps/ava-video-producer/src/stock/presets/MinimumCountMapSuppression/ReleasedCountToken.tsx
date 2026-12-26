import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { makeCountCopyPositionFromFrame } from "./makeCountCopyPositionFromFrame";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { makePublicCellsFromInput } from "./makePublicCellsFromInput";
import type { ReactNode } from "react";

type Props = {
  cell: ReturnType<typeof makePublicCellsFromInput>[number];
  frame: number;
  accent: string;
};
function _getArrivalFit({
  cell,
  x,
  y,
  radius,
  theme,
}: Readonly<Arrival>): MeasuredSvgTextFit {
  const identity = {
    slotId: `cells.${cell.index}.public.count`,
    fieldPath: ["cells", cell.index, "count"],
  };
  const left = 550 + (cell.index % 2) * 190;
  const top = 170 + Math.floor(cell.index / 2) * 100;
  // The release count crosses open space before it reaches its tile.
  if (x !== left + 85 || y !== top + 78) {
    return identity;
  }
  if (cell.status !== "zero") {
    return {
      ...identity,
      container: { left, top, width: 170, height: 88, radius, stroke: 0.5 },
    };
  }
  const width = 170;
  const valueRole = theme.semantic.text.graphic.value;
  const slot = getSingleLineSlotFromHint({
    hint: { ...identity, width },
    item: "minimum-count-map-suppression",
    tokenPath: "text.graphic.value",
    text: String(cell.value),
    x,
    y,
    anchor: "middle",
    fontSize: valueRole.fontSize,
    role: {
      ...valueRole,
      fontStyle: undefined,
      letterSpacing: undefined,
      textTransform: undefined,
      fontVariantNumeric: undefined,
      strokeWidth: undefined,
      alpha: 1,
    },
  });
  return { ...identity, width, bounds: _getZeroRingBounds(slot) };
}

function _getZeroRingBounds(
  slot: ReturnType<typeof getSingleLineSlotFromHint>,
) {
  const centerY = slot.y - 2;
  const innerRadius = 9.5;
  const paint = getStockTextPaint(slot);
  const distance = paint
    ? Math.max(Math.abs(centerY - paint.yMin), Math.abs(paint.yMax - centerY))
    : 0;
  // Use the chord at the run's farthest vertical extent inside the circle.
  const halfWidth =
    Math.floor(Math.sqrt(Math.max(0, innerRadius ** 2 - distance ** 2)) * 64) /
    64;
  return {
    x: slot.x - halfWidth,
    y: centerY - innerRadius,
    width: Math.max(0.01, halfWidth * 2),
    height: innerRadius * 2,
  };
}

/** Only permitted numeric copies travel between the local and released maps. */
export function ReleasedCountToken({
  cell,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { x, y } = makeCountCopyPositionFromFrame({
    motion,
    frame,
    index: cell.index,
  });
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(
    tokens.corner.cell,
  );
  const opacity = motion.ramp(
    frame,
    106 + cell.index * motion.scaleStagger(2),
    motion.press.duration,
  );
  const fit = _getArrivalFit({ cell, x, y, radius, theme });
  return (
    <MeasuredSvgText
      role="value"
      fit={fit}
      nativePresentation={{ "aria-label": String(cell.value), opacity }}
    >
      <text
        data-released-count={cell.value}
        aria-label={String(cell.value)}
        x={x}
        y={y}
        fontFamily={tokens.text.graphic.value.fontFamily}
        fontWeight={tokens.text.graphic.value.fontWeight}
        fontSize={tokens.text.graphic.value.fontSize}
        fill={accent}
        textAnchor="middle"
        opacity={opacity}
      >
        {cell.value}
      </text>
    </MeasuredSvgText>
  );
}

type Arrival = Pick<Props, "cell"> & {
  x: number;
  y: number;
  radius: number;
  theme: ResolvedVideoTheme;
};
