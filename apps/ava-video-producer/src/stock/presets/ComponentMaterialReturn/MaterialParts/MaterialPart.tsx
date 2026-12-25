import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MaterialRouteMark } from "../MaterialRouteMark";
import { MATERIAL_WORDS } from "../materialWords.constants";
import { ROUTE_CATEGORY_KEYS } from "../routeColors";
import { MaterialPartsShared } from "./MaterialPartsShared";
import { PartWords } from "./PartWords";
import type { MaterialBoard, Point } from "../getMaterialBoardFromInput";
import type { getMaterialItemsFromInput } from "../getMaterialItemsFromInput";
import type { MaterialType } from "../useMaterialType";
import type { ReactNode } from "react";

type Props = {
  item: ReturnType<typeof getMaterialItemsFromInput>[number];
  index: number;
  fieldPath: ReadonlyArray<string | number>;
  point: Point;
  size: MaterialBoard["part"];
  unit: string;
  type: MaterialType;
};

/** The mark of the route, inside the lower edge of a part. */
const MARK = { inset: 5, rise: 6.5 };

/** One numbered part in the color of its route, with its mass if it fits. */
export function MaterialPart({
  item: { id, massKg, origin, route },
  index,
  fieldPath,
  point: { x, y },
  size,
  unit,
  type,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { categorical } = GraphicThemeHooks.useGraphicTokens().color;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const color = categorical[ROUTE_CATEGORY_KEYS[route]];
  const { REPLACEMENT_CORNER, SOURCE_CORNER } = MaterialPartsShared;
  const radius = scales.corner(
    origin === "replacement" ? REPLACEMENT_CORNER : SOURCE_CORNER,
  );
  const container = { left: x, top: y, ...size, radius, stroke: 0.5 };
  return (
    <g>
      <SteadyRect
        data-part={index}
        data-part-id={id}
        data-origin={origin}
        data-route={route}
        data-mass={massKg}
        {...{ x, y, ...size }}
        rx={radius}
        fill={color}
        fillOpacity={scales.wash(atomic.opacity["22"])}
        stroke={color}
      />
      <MaterialRouteMark
        data-part-tag={index}
        route={route}
        x={x + MARK.inset}
        y={y + size.height - MARK.rise}
        width={size.width - 2 * MARK.inset}
        height={MATERIAL_WORDS.mark.height}
      />
      <PartWords {...{ index, massKg, unit, fieldPath, container, type }} />
    </g>
  );
}
