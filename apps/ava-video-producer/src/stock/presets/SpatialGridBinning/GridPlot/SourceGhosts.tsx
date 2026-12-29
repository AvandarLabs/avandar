import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { GridScene } from "../useGridScene/makeGridSceneFromInputAndFrame";
import type { ReactNode } from "react";
import { propNotEq } from "@avandar/utils";

/** Smaller than a token. */
const GHOST_RADIUS = 4;

/** A faint ghost at the source position of each point that has left. */
export function SourceGhosts({
  points,
}: Readonly<Pick<GridScene, "points">>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const away = points.filter(propNotEq("state", "waiting"));
  return away.map(({ id, source }) => {
    return (
      <circle
        key={id}
        data-source-ghost={id}
        cx={source.x}
        cy={source.y}
        r={GHOST_RADIUS}
        fill={color.inactive}
        opacity={atomic.opacity["35"]}
      />
    );
  });
}
