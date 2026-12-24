import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLOT } from "../gridPlaces.constants";
import type { Input } from "../SpatialGridBinning.schema";
import type { GridBox } from "../useGridScene/makeGridSceneFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  grid: Input["grid"];
  boxes: readonly GridBox[];
  accent: string;
  lineWidth: number;
};

function _getArea({
  box: { column, row },
  grid,
}: Readonly<{ box: GridBox; grid: Input["grid"] }>) {
  const side = PLOT.size / grid.columns;
  return {
    ...{ width: side, height: side },
    x: PLOT.x + column * side,
    y: PLOT.y + row * side,
  };
}

/**
 * The same grid as in the result, over the points. A box is outlined while
 * points of it are on their way.
 */
export function SourceBoxes({
  grid,
  boxes,
  accent,
  lineWidth,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const answerWidth = useCappedStroke("emphasis");
  const answering = boxes.filter(({ members }) => {
    return members.some(({ state }) => {
      return state === "moving";
    });
  });
  return (
    <g>
      {boxes.map((box) => {
        return (
          <SteadyRect
            key={box.cell}
            {...{ ..._getArea({ box, grid }), strokeWidth: lineWidth }}
            fill="none"
            stroke={color.line}
          />
        );
      })}
      {answering.map((box) => {
        return (
          <SteadyRect
            key={box.cell}
            data-source-cell={box.cell}
            {...{ ..._getArea({ box, grid }), strokeWidth: answerWidth }}
            fill="none"
            stroke={accent}
          />
        );
      })}
    </g>
  );
}
