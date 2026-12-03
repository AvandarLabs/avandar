import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CatchmentDefinitions } from "./CatchmentDefinitions/CatchmentDefinitions";
import { CatchmentFootprints } from "./CatchmentFootprints";
import { CatchmentNames } from "./CatchmentNames";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  progress: number;
  accent: string;
  id: string;
  slots: readonly TextSlot[];
};
/**
 * Opaque union masks remove duplicate shading and retain only the outer edge.
 */
export function CatchmentGeometry({
  input,
  progress,
  accent,
  id,
  slots,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const definitionId = `catchment-${Array.from(id)
    .map((character) => {
      return character.codePointAt(0)?.toString(16);
    })
    .join("-")}`;
  return (
    <g>
      <CatchmentDefinitions
        input={input}
        definitionId={definitionId}
        accent={accent}
      />
      <rect
        x={60}
        y={150}
        width={500}
        height={300}
        rx={scales.corner(tokens.corner.cell)}
        fill={tokens.color.surface}
      />
      <CatchmentFootprints
        input={input}
        progress={progress}
        accent={accent}
        definitionId={definitionId}
      />
      <CatchmentNames input={input} accent={accent} slots={slots} />
    </g>
  );
}
