import { GraphicThemeHooks } from "../GraphicThemeHooks";
import type { ReactNode } from "react";

/** Renders the resolved ProgressBar height for graphic theme hook tests. */
export function GraphicThemeBarProbe({
  height,
}: Readonly<{ height?: number }>): ReactNode {
  return (
    <span>
      {
        GraphicThemeHooks.useGraphicProps({
          name: "ProgressBar",
          props: { height },
        }).height
      }
    </span>
  );
}
