import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ReactNode } from "react";

type Props = { goods: Input["goods"]; layout: ShopLayout; color: string };

/**
 * A dashed place for every unit a good has or gets. It is a faint copy of the
 * good's own outline, so an empty place is always quieter than a good.
 */
export function ShelfPlaces({
  goods,
  layout,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return goods.map(({ id, openingUnits, incomingUnits }, row) => {
    const places = layout.slots[row].slice(0, openingUnits + incomingUnits);
    return places.map(({ x, y }) => {
      return (
        <SteadyRect
          key={`${id}:${x}`}
          x={x - 14}
          y={y - 17}
          width={28}
          height={34}
          rx={scales.corner(tokens.corner.chip)}
          fill="none"
          stroke={color}
          strokeOpacity={tokens.alpha.dimmed}
          strokeWidth={Math.min(2, scales.stroke(tokens.stroke.guide))}
          strokeDasharray={tokens.dash.guide.join(" ")}
        />
      );
    });
  });
}
