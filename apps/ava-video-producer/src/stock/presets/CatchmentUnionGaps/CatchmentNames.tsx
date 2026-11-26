import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFootprintDashFromIndex } from "./getFootprintDashFromIndex";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";
/** Inputs for CatchmentNames. */
type Props = { input: Input; accent: string; slots: readonly TextSlot[] };
/** Matched line swatches identify up to four authored service footprints. */
export function CatchmentNames({
  input,
  accent,
  slots,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {input.catchments.map((catchment, index) => {
        return (
          <g key={catchment.id}>
            <SketchedShape
              shape={{
                kind: "line",
                x1: 40 + index * 230,
                y1: 78,
                x2: 68 + index * 230,
                y2: 78,
              }}
              profile={tokens.sketch.shape}
              stroke={
                [
                  accent,
                  tokens.color.accentAlt,
                  tokens.color.highlight,
                  tokens.color.positive,
                ][index]
              }
              strokeWidth={scales.stroke(tokens.stroke.emphasis)}
              strokeDasharray={getFootprintDashFromIndex({ atomic, index })}
            />
            <CheckedLabels slots={slots} ids={[`catchments.${index}.label`]} />
          </g>
        );
      })}
    </g>
  );
}
