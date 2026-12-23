import { AquiferCutawayFlowGuide } from "../AquiferCutawayFlowGuide/AquiferCutawayFlowGuide";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  AquiferCutawayDrawOnLengthValue,
  AquiferFlowPath,
} from "../AquiferCutaway";
import type { ReactNode } from "react";

type Props = {
  paths: readonly AquiferFlowPath[];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
  drawOnLength: AquiferCutawayDrawOnLengthValue;
};

/** Renders the paths layer with authored geometry. */
export function AquiferFlowPaths({
  paths,
  tokens,
  scales,
  atomic,
  drawOnLength: DRAW_ON_LENGTH,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {paths.map(
        ({ key, number, x, y, path, progress, value, color, valueField }) => {
          return (
            <AquiferCutawayFlowGuide
              key={key}
              itemKey={key}
              {...{ path, tokens, scales, atomic, value, valueField }}
              drawOnLength={DRAW_ON_LENGTH}
              {...{ progress, color, number, x, y }}
            />
          );
        },
      )}
    </>
  );
}
