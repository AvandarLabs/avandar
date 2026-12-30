import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  box: { x: number; y: number; width: number; height: number; rx?: number };
  accent: string;
  /** How far the accent has come in over the quiet border. */
  accentOpacity: number;
  /** Names the box in the markup. */
  "data-citation-tab"?: string;
};

/**
 * A box whose border turns from the quiet line color to the accent. The
 * selected sheet and the citation mark share it, so both turn together.
 */
export function AccentedBox({
  box,
  accent,
  accentOpacity,
  ...names
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <SteadyRect
        {...names}
        {...box}
        fill={color.surface}
        stroke={color.line}
      />
      {accentOpacity > 0 ? (
        <SteadyRect
          {...box}
          fill="none"
          stroke={accent}
          opacity={accentOpacity}
        />
      ) : undefined}
    </>
  );
}
