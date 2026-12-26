import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROUTE_CATEGORY_KEYS } from "./routeColors";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = { input: Input };
const ROUTES = [
  { route: "reuse", x: 45, y: 120, width: 300 },
  { route: "repair", x: 380, y: 120, width: 300 },
  { route: "recycle", x: 730, y: 70, width: 210 },
  { route: "residue", x: 730, y: 160, width: 210 },
  { route: "replacement", x: 50, y: 170, width: 300 },
] as const;
function _getMaterialCaptions(
  input: Input,
): ReadonlyArray<ComponentProps<typeof SceneLabel>> {
  return [
    {
      fit: { slotId: "copy.returned", fieldPath: ["copy", "returned"] },
      text: input.copy.returned,
      x: 50,
      y: 70,
      width: 270,
    },
    {
      fit: { slotId: "copy.output", fieldPath: ["copy", "output"] },
      text: input.copy.output,
      x: 420,
      y: 70,
      width: 280,
    },
  ];
}

/**
 * Stable captions and route swatches remain above the complete handling path.
 */
export function MaterialCaptions({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const captions = _getMaterialCaptions(input);
  return (
    <g>
      {captions.map((label) => {
        return <SceneLabel key={label.x} {...label} />;
      })}
      {ROUTES.map(({ route, x, y, width }) => {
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
            <SceneLabel
              text={input.copy[route]}
              fit={{ slotId: `copy.${route}`, fieldPath: ["copy", route] }}
              x={x}
              y={y}
              width={width}
            />
          </g>
        );
      })}
    </g>
  );
}
