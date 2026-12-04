import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { CoordinationTeamOrdinal } from "../CoordinationTeamOrdinal/CoordinationTeamOrdinal";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { getCoordinationPlaceColorFromIndex } from "../getCoordinationPlaceColorFromIndex";
import type { getTeamMarkerPoseFromInputAndFrame } from "../getTeamMarkerPoseFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  x: ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["x"];
  y: ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["y"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  color: ReturnType<typeof getCoordinationPlaceColorFromIndex>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

/** Renders the outline with authored geometry. */
export function CoordinationMarkerShape(props: Readonly<Props>): ReactNode {
  const { input, index, x, y, tokens, color, scales } = props;
  const isFlag = input.markerStyle === "flags";
  const box = {
    x: x - (isFlag ? 6 : 7),
    y: y - 9,
    width: isFlag ? 13 : 14,
    height: isFlag ? 16 : 18,
  };
  const radius = isFlag ? 0 : scales.corner(tokens.corner.chip);
  const strokeWidth = scales.stroke(tokens.stroke.default);
  return (
    <>
      {isFlag ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${x - 6} ${y + 9} V${y - 9} H${x + 7} V${y + 7} H${x - 6}`,
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={color}
          strokeWidth={strokeWidth}
        />
      ) : (
        <StockRect
          {...box}
          rx={radius}
          fill={tokens.color.surface}
          stroke={color}
          strokeWidth={strokeWidth}
        />
      )}
      <CoordinationTeamOrdinal
        {...{ index, tokens, x, y }}
        container={_getMarkerContainer({ box, radius, strokeWidth })}
      />
    </>
  );
}

function _getMarkerContainer({
  box,
  radius,
  strokeWidth,
}: Readonly<{
  box: { x: number; y: number; width: number; height: number };
  radius: number;
  strokeWidth: number;
}>) {
  return {
    left: box.x,
    top: box.y,
    width: box.width,
    height: box.height,
    radius,
    stroke: strokeWidth / 2,
  };
}
