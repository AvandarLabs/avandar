import { useMemo } from "react";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getStillDiagramLayout } from "./getStillDiagramLayout/getStillDiagramLayout";
import type { StillDiagramLayout } from "./getStillDiagramLayout/getStillDiagramLayout";
import type { StillDiagramSource } from "./StillDiagram.types";

/** Fits a diagram's label and picture into its card, in the theme's type. */
export function useStillDiagramLayout({
  label,
  labelSide,
  overlay: { target: card },
}: Readonly<StillDiagramSource>): StillDiagramLayout {
  const role = useVideoTokens().text.stage.floatingLabel;
  const { padding, offset: gap } = useVideoProps({
    name: "FloatingLabel",
    props: {},
  });
  return useMemo(() => {
    const { x = 0, y = 0 } = padding;
    return getStillDiagramLayout({
      label,
      labelSide,
      role,
      card,
      padding: { x, y },
      gap,
    });
  }, [label, labelSide, role, card, padding, gap]);
}
