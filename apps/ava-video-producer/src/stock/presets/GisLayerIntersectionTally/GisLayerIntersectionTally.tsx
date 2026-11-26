import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGisLayerIntersectionTallyTextSlots } from "./getGisLayerIntersectionTallyTextSlots/getGisLayerIntersectionTallyTextSlots";
import { GisLabels } from "./GisLabels";
import { GisLayerIntersectionTallyHouseholdsLayer } from "./GisLayerIntersectionTallyHouseholdsLayer/GisLayerIntersectionTallyHouseholdsLayer";
import { getGisTallyQuantities } from "./GisLayerIntersectionTallyTextGeometry";
import { LayerGeometry } from "./LayerGeometry";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { isGisHouseholdSelected } from "./GisLayerIntersectionTallyTextGeometry";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Register geometric layers, preserve records and tally the chosen set measure.
 */
export function GisLayerIntersectionTally({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getGisLayerIntersectionTallyTextSlots({ input, theme });
  const { selected, selectedQuantity, totalQuantity } =
    getGisTallyQuantities(input);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <LayerGeometry input={input} frame={frame} accent={accent} />
        <SketchedShape
          shape={{ kind: "path", d: "M565 155 H555 V510 H565" }}
          profile={tokens.sketch.shape}
          data-counting-bracket="true"
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
        <GisLayerIntersectionTallyHouseholdsLayer
          input={input}
          frame={frame}
          selected={[...selected]}
          accent={accent}
        />
        <GisLabels
          input={input}
          selectedQuantity={selectedQuantity}
          totalQuantity={totalQuantity}
          frame={frame}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}

/** Selection predicate type exported for household layer props. */
export type GisLayerIntersectionTallyIsSelectedCallable = (
  options: Readonly<{
    input: Input;
    household: Input["households"][number];
  }>,
) => ReturnType<typeof isGisHouseholdSelected>;
