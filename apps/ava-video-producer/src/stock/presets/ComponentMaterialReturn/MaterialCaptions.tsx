import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROUTE_CATEGORY_KEYS } from "./routeColors";
import { SceneLabel } from "./SceneLabel";
import type { ReactNode } from "react";

const ROUTES = [
  { route: "reuse", x: 45, y: 120 },
  { route: "repair", x: 380, y: 120 },
  { route: "recycle", x: 730, y: 70 },
  { route: "residue", x: 730, y: 160 },
  { route: "replacement", x: 50, y: 170 },
] as const;

/**
 * Stable captions and route swatches remain above the complete handling path.
 */
export function MaterialCaptions(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SceneLabel slotId="copy.returned" />
      <SceneLabel slotId="copy.output" />
      {ROUTES.map(({ route, x, y }) => {
        return (
          <g key={route}>
            <rect
              data-route-key={route}
              x={x - 18}
              y={y - 10}
              width={10}
              height={10}
              fill={tokens.color.categorical[ROUTE_CATEGORY_KEYS[route]]}
            />
            <SceneLabel slotId={`copy.${route}`} />
          </g>
        );
      })}
    </g>
  );
}
