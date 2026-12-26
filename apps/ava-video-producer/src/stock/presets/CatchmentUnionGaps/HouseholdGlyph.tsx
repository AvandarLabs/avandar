import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GapEmphasis } from "./GapEmphasis";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = {
  householdId: string;
  index: number;
  railY: number;
  color: string;
  covered: boolean;
  progress: number;
  gapEmphasis: Input["gapEmphasis"];
};
function _getHouseNumberFit({
  railY,
  index,
  role,
}: Readonly<{ railY: number; index: number; role: ResolvedTypeStyle }>) {
  return {
    slotId: `households.${index}.index`,
    fieldPath: ["households", index],
    bounds: _getHouseNumberBounds({ railY, index, role }),
  };
}

function _getHouseNumberBounds({
  railY,
  index,
  role,
}: Readonly<{
  railY: number;
  index: number;
  role: ResolvedTypeStyle;
}>) {
  const slot = getSingleLineSlotFromHint({
    item: "catchment-union-gaps",
    role: {
      ...role,
      fontStyle: undefined,
      letterSpacing: undefined,
      textTransform: undefined,
      fontVariantNumeric: undefined,
      strokeWidth: undefined,
      alpha: 1,
    },
    tokenPath: "text.graphic.data",
    text: String(index + 1),
    fontSize: role.fontSize,
    x: 638,
    y: railY + 6,
    anchor: "middle",
  });
  const ink = getStockTextPaint(slot);
  // The 8-by-7 roof slope narrows the house at the top of the ordinal.
  const roofEdge = Math.hypot(8, 7);
  const eavesY = railY - 1;
  const roofHeight = ink ? Math.max(0, eavesY - ink.yMin) : 0;
  const halfWidth = roofHeight
    ? Math.max(0.005, Math.min(7.5, 8 * (1 - roofHeight / 7) - roofEdge / 14))
    : 7.5;
  const top = railY - 8 + roofEdge / 16;
  return {
    x: 638 - halfWidth,
    y: top,
    width: 2 * halfWidth,
    height: railY + 8.5 - top,
  };
}

/** Keyed house silhouettes use outline or hatched gap emphasis. */
export function HouseholdGlyph(props: Readonly<Props>): ReactNode {
  const { householdId, index, railY, color, covered, progress, gapEmphasis } =
    props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SketchedShape
        shape={{ kind: "path", d: `M630 ${railY - 1} l8 -7 l8 7 v10 h-16 Z` }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={color}
      />
      <MeasuredSvgText
        role="data"
        fit={_getHouseNumberFit({
          railY,
          index,
          role: tokens.text.graphic.data,
        })}
      >
        <text
          x={638}
          y={railY + 6}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
          textAnchor="middle"
          fill={tokens.color.text}
        >
          {index + 1}
        </text>
      </MeasuredSvgText>
      <GapEmphasis
        householdId={householdId}
        railY={railY}
        covered={covered}
        progress={progress}
        gapEmphasis={gapEmphasis}
      />
    </g>
  );
}
