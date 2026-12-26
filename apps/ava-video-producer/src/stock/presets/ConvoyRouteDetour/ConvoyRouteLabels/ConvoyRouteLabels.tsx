import { ConvoyLabel } from "../ConvoyLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

const ROUTE_LABEL_FONT_SIZE = 14;

type Props = {
  input: Input;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Paints optional route captions along the bottom rail for ConvoyCopy. */
export function ConvoyRouteLabels({
  input,
  accent,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.showRouteLabels
        ? input.routes.map((route, index) => {
            return (
              <ConvoyLabel
                key={route.role}
                text={route.label}
                fieldPath={["routes", index, "label"]}
                x={350 + index * 300}
                y={505}
                width={270}
                fontSize={ROUTE_LABEL_FONT_SIZE}
                maxLines={3}
                color={
                  route.role === "detour" ? accent : tokens.color.textMuted
                }
              />
            );
          })
        : undefined}
    </>
  );
}
