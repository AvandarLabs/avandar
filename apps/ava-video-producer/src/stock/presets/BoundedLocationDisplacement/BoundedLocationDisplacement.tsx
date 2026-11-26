import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBoundedLocationTextSlots } from "./getBoundedLocationTextSlots/getBoundedLocationTextSlots";
import { LocalDisplacementMap } from "./LocalDisplacementMap";
import { PublicDisplacementMap } from "./PublicDisplacementMap";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

const HEADER_AND_BOUND_IDS = [
  "copy.context",
  "labels.source",
  "labels.display",
  "copy.before",
  "copy.after",
  "labels.bound",
] as const;

type Props = GraphicProps & { input: Input };
/**
 * Separate local offset computation and deliberately approximate disclosure.
 */
export function BoundedLocationDisplacement({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getBoundedLocationTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <LocalDisplacementMap input={input} frame={frame} accent={accent} />
        <PublicDisplacementMap
          input={input}
          frame={frame}
          accent={accent}
          slots={slots}
        />
        <CheckedLabels slots={slots} ids={HEADER_AND_BOUND_IDS} />
        {input.locations.map((location, index) => {
          return (
            <CheckedLabels
              key={location.id}
              slots={slots}
              ids={[`locations.${index}.bound`]}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
