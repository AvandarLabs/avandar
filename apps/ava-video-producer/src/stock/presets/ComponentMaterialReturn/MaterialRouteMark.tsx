import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROUTE_CATEGORY_KEYS } from "./routeColors";
import type { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import type { ReactNode } from "react";

type Props = {
  route: ReturnType<typeof getMaterialItemsFromInput>[number]["route"];
  x: number;
  y: number;
  width: number;
  height: number;
  [data: `data-${string}`]: string | number;
};

/**
 * The colored mark of a route. Parts, zones and names carry the same one, so
 * that a part can be followed from its name to its place.
 */
export function MaterialRouteMark({
  route,
  ...rect
}: Readonly<Props>): ReactNode {
  const { categorical } = GraphicThemeHooks.useGraphicTokens().color;
  return <rect {...rect} fill={categorical[ROUTE_CATEGORY_KEYS[route]]} />;
}
