import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getStagePoint } from "../convoyPathHelpers";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = {
  route: Input["routes"][number];
  stroke: string;
  strokeWidth: number;
  strokeOpacity?: number;
};

/** One authored road of `ConvoyMap`, whole on every frame. */
export function ConvoyRoute({ route, ...line }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      {...line}
      shape={{
        kind: "path",
        d: route.points
          .map((point, index) => {
            const { x, y } = getStagePoint(point);
            return `${index ? "L" : "M"}${x} ${y}`;
          })
          .join(" "),
      }}
      profile={sketch.shape}
      data-road={route.role}
      data-route-id={route.id}
      strokeLinejoin="round"
    />
  );
}
