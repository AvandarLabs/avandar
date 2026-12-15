import { Text } from "../../graphics-common/Text";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { makeCoordinateTriageFromInputAndFrame } from "./makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  row: ReturnType<typeof makeCoordinateTriageFromInputAndFrame>["rows"][number];
  frame: number;
  accent: string;
};

function _getTokenFit({
  row,
  strokeWidth,
  travel,
}: Readonly<{
  row: Props["row"];
  strokeWidth: number;
  travel:
    | Pick<TextFitHint, "unsupportedGeometry" | "unsupportedGeometryField">
    | undefined;
}>): TextFitHint {
  const container = {
    left: row.x - 9,
    top: row.y - 9,
    width: 18,
    height: 18,
    radius: 9,
    stroke: strokeWidth / 2,
  };
  return {
    slotId: `rows.${row.index}.token`,
    fieldPath: ["rows", row.index, "id"],
    container,
    // The token rides the travel curve, so an overshoot can carry it anywhere.
    unsupportedGeometry: travel?.unsupportedGeometry,
    unsupportedGeometryField: travel?.unsupportedGeometryField,
  };
}

/** Coincident copies yield to the indexed representative and source keys. */
export function TriageRowToken({
  row,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const travel = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [],
  });
  const opacity =
    row.reason === "plotted" && row.representativeIndex !== row.index
      ? 1 - motion.ramp(frame, row.arrivedAt, motion.chip)
      : 1;
  const strokeWidth = shapes.stroke(stroke.hairline);
  return (
    <g data-moving-row-key={row.id} opacity={opacity}>
      <SketchedShape
        data-row-token={row.id}
        shape={{ kind: "circle", cx: row.x, cy: row.y, r: 9 }}
        profile={sketch.shape}
        fill={color.surface}
        stroke={row.reason === "plotted" ? accent : color.highlight}
        strokeWidth={strokeWidth}
      />
      <Text
        fit={_getTokenFit({ row, strokeWidth, travel })}
        role="data"
        x={row.x}
        y={row.y + 4}
        anchor="middle"
      >
        {row.index + 1}
      </Text>
    </g>
  );
}
