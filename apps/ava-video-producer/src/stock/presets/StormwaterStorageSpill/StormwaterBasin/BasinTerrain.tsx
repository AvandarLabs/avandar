import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSidedX, STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { makePathFromPoints } from "../WaterRoutes/makePathFromPoints";
import type { OverflowSide } from "../stormwaterPlaces.constants";
import type { ReactNode } from "react";

type Props = { side: OverflowSide; crestY: number };

const { bank, basin, mouths, trench, groundBottom } = STORMWATER_PLACES;

/** The edge of the ground from left to right, for a spill to the right. */
function _getEdges(crestY: number): Array<Array<[x: number, y: number]>> {
  const { floor } = basin;
  const reach = mouths.width / 2;
  return [
    [
      [bank.left, bank.y],
      [basin.left, bank.y],
      [basin.left, floor],
      [mouths.infiltration - reach, floor],
    ],
    [
      [mouths.infiltration + reach, floor],
      [mouths.discharge - reach, floor],
    ],
    [
      [mouths.discharge + reach, floor],
      [basin.right, floor],
      [basin.right, crestY],
      [trench.left, crestY],
      [trench.left, trench.floor],
      [trench.right, trench.floor],
      [trench.right, bank.y],
      [bank.right, bank.y],
    ],
  ];
}

/**
 * The ground in section. The bank on the side of the spill is cut down to the
 * crest, which is where the capacity of the basin ends, and drops into a
 * trench at its far end. Two openings in the floor lead to the outlets.
 */
export function BasinTerrain({ side, crestY }: Readonly<Props>): ReactNode {
  const { alpha, color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const edges = _getEdges(crestY).map((edge) => {
    return edge.map(([x, y]) => {
      return { x: getSidedX({ x, side }), y };
    });
  });
  const underside = [bank.right, bank.left].map((x) => {
    return { x: getSidedX({ x, side }), y: groundBottom };
  });
  return (
    <>
      <path
        d={`${makePathFromPoints([...edges.flat(), ...underside])} Z`}
        fill={color.line}
        fillOpacity={scales.wash(alpha.ghost)}
      />
      <g data-terrain>
        {edges.map((edge) => {
          return (
            <SteadyShape
              key={edge[0].x}
              shape={{ kind: "path", d: makePathFromPoints(edge) }}
              profile={sketch.shape}
              stroke={color.line}
              strokeWidth={strokeWidth}
              strokeLinejoin="round"
            />
          );
        })}
      </g>
    </>
  );
}
