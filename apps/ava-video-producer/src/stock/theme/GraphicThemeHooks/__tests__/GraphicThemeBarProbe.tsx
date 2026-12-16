import { GraphicThemeHooks } from "../GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  height?: number;
};

/** Renders the resolved ProgressBar height for graphic theme hook tests. */
export function GraphicThemeBarProbe({ height }: Readonly<Props>): ReactNode {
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
