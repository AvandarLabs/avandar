import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROUTE_CATEGORY_KEYS } from "../routeColors";
import { SceneLabel } from "../SceneLabel";
import { MaterialPartsShared } from "./MaterialPartsShared";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { getMaterialItemsFromInput } from "../getMaterialItemsFromInput";
import type { ReactNode } from "react";

type Props = {
  item: ReturnType<typeof getMaterialItemsFromInput>[number];
  index: number;
  fieldPath: ReadonlyArray<string | number>;
  point: Readonly<{ x: number; y: number }>;
};

function _getOrdinalContainer({
  point,
  radius,
}: Readonly<{ point: Props["point"]; radius: number }>): TextFitContainer {
  return {
    left: point.x,
    top: point.y,
    width: 24,
    height: 24,
    radius,
    stroke: 0.5,
  };
}

/** One numbered part, tinted by the route it takes. */
export function MaterialPart(props: Readonly<Props>): ReactNode {
  const { item, index, point, fieldPath } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const color = tokens.color.categorical[ROUTE_CATEGORY_KEYS[item.route]];
  const radius = scales.corner(
    item.origin === "replacement"
      ? MaterialPartsShared.REPLACEMENT_CORNER
      : MaterialPartsShared.SOURCE_CORNER,
  );
  const container = _getOrdinalContainer({ point, radius });
  return (
    <g>
      <StockRect
        data-part={index}
        data-part-id={item.id}
        data-origin={item.origin}
        data-route={item.route}
        data-mass={item.massKg}
        x={point.x}
        y={point.y}
        width={24}
        height={24}
        rx={radius}
        fill={color}
        fillOpacity={scales.wash(atomic.opacity["22"])}
        stroke={color}
      />
      <SceneLabel
        text={String(index + 1)}
        fit={{
          slotId: `${fieldPath.join(".")}.ordinal`,
          fieldPath,
          container,
        }}
        x={point.x + 4}
        y={point.y + 16}
        width={20}
        lines={1}
      />
    </g>
  );
}
