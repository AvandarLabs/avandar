import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { TEXT_RULES } from "./textRules.constants";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  x: number;
  y: number;
};
/** Draws the page text-line guides. */
export function DocumentTextRules({
  tokens,
  x,
  y,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {TEXT_RULES.ys.map((ruleY) => {
        return (
          <SteadyShape
            key={ruleY}
            shape={{
              kind: "path",
              d: `M${x + TEXT_RULES.x} ${y + ruleY} h${TEXT_RULES.width}`,
            }}
            profile={tokens.sketch.shape}
            stroke={tokens.color.line}
            strokeOpacity={tokens.alpha.dimmed}
          />
        );
      })}
    </>
  );
}
