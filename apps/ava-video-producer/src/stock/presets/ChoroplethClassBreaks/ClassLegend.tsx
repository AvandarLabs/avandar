import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassLegendHeading } from "./ClassLegendHeading";
import { ClassRange } from "./ClassRange";
import { MissingClassKey } from "./MissingClassKey";
import type { ReactNode } from "react";

type Props = { index: number; accent: string };
/** One authored classification legend retains all three distinct categories. */
export function ClassLegend({ index, accent }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-class-legend-index={index}>
      <ClassLegendHeading index={index} />
      <ClassRange slotId={`schemes.${index}.lower`} color={color.accentAlt} />
      <ClassRange slotId={`schemes.${index}.upper`} color={accent} />
      <MissingClassKey slotId={`schemes.${index}.missing`} />
    </g>
  );
}
