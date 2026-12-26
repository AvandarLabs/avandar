import { useMemo } from "react";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShelterLayout } from "./getShelterLayout";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ShelterLayout } from "./shelterLayout.types";

/** Where everything stands, which no frame changes. */
export function useShelterLayout(input: Input): ShelterLayout {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const words = GraphicThemeHooks.useGraphicFontSize("xs");
  const area = GraphicThemeHooks.useGraphicFontSize("md");
  const figure = GraphicThemeHooks.useGraphicFontSize("6xl");
  const line = useCappedStroke("hairline");
  return useMemo(() => {
    return getShelterLayout({
      input,
      role,
      line,
      themeSizes: { words, figure, area },
    });
  }, [input, role, line, words, figure, area]);
}
