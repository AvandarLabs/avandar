import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BoxAddress } from "./BoxAddress";
import { BoxCount } from "./BoxCount";
import { BoxKeys } from "./BoxKeys";
import type { DrawnGridScene } from "../useGridScene/useGridScene";
import type { ReactNode } from "react";

type Props = { scene: DrawnGridScene };

/**
 * The boxes the points are counted in. Each is shaded by its share of all
 * supplied points, one step darker with every point that lands.
 */
export function GridBoxes({ scene }: Readonly<Props>): ReactNode {
  const { boxes, points, paint, keySize } = scene;
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const shaded = boxes.map((box) => {
    const { x, y, width, height } = box.place;
    const shade = paint.getShade(box.arrived.length / points.length);
    return { box, shade, area: { x, y, width, height } };
  });
  return (
    <g>
      {shaded.map(({ box, shade, area }) => {
        return (
          <rect
            key={box.cell}
            data-cell-shade={box.cell}
            {...area}
            fill={shade.fill}
          />
        );
      })}
      {shaded.map(({ box, area }) => {
        return (
          <SteadyRect
            key={box.cell}
            data-cell-count={box.numArrived}
            {...area}
            fill="none"
            stroke={color.line}
            strokeWidth={paint.lineWidth}
          />
        );
      })}
      {shaded.map(({ box, shade }) => {
        return (
          <g key={box.cell}>
            <BoxAddress box={box} ink={shade.ink} />
            <BoxCount {...{ box, ink: shade.ink, numPoints: points.length }} />
            <BoxKeys {...{ box, ink: shade.ink, keySize }} />
          </g>
        );
      })}
    </g>
  );
}
