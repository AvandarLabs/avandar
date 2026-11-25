import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEqualCountUnequalVolumeTextSlots } from "./getEqualCountUnequalVolumeTextSlots/getEqualCountUnequalVolumeTextSlots";
import { VolumeShelf } from "./VolumeShelf/VolumeShelf";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

/** Two equal-cardinality collections and one byte measurement scale. */
export type Props = GraphicProps & { input: Input };

const CHROME_SLOT_IDS = [
  "copy.count",
  "copy.size",
  "itemKind",
  "measure.basisLabel",
  "copy.proxyNote",
  "copy.example",
] as const;

/**
 * Retained count marks reveal unequal byte quantities without changing grain.
 */
export function EqualCountUnequalVolume({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getEqualCountUnequalVolumeTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={CHROME_SLOT_IDS} />
        {input.groups.map((group, index) => {
          return (
            <VolumeShelf
              key={group.id}
              group={group}
              input={input}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
