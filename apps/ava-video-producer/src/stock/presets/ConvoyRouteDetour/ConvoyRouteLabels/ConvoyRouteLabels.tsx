import { ConvoyCheckedLabel } from "../ConvoyCheckedLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders optional route rail labels from their checked text slots. */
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
              <ConvoyCheckedLabel
                key={route.role}
                slotId={`routes.${index}.label`}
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
