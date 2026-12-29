import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The card's box with the theme's border. */
  panel: Readonly<{
    x: number;
    y: number;
    width: number;
    height: number;
    rx: number;
    strokeWidth: number;
  }>;
  accent: string;
  /** How far the selected look has come in, 0 before the option is seated. */
  selectedOpacity: number;
};

/** An option's card, outlined in the accent once the option is selected. */
export function OptionPanel({
  panel,
  accent,
  selectedOpacity,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <SteadyRect {...panel} fill={color.surface} stroke={color.line} />
      {selectedOpacity > 0 ? (
        <g data-selected="replacement">
          <SteadyRect
            {...panel}
            fill="none"
            stroke={accent}
            opacity={selectedOpacity}
          />
        </g>
      ) : null}
    </>
  );
}
