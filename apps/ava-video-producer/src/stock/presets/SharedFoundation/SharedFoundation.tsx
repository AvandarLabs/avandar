import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FoundationApproach } from "./FoundationApproach/FoundationApproach";
import { FoundationBase } from "./FoundationBase/FoundationBase";
import { FoundationCheckedLabel } from "./FoundationCheckedLabel";
import { getSharedFoundationTextSlots } from "./getSharedFoundationTextSlots/getSharedFoundationTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";

/** Two authored approaches and their single shared principle. */
export type Props = GraphicProps & { input: Input };

/** Distinct approaches lift to reveal one continuous common foundation. */
export function SharedFoundation({
  input,
  frame,
  accent,
  ...remainingProps
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getSharedFoundationTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <g opacity={motion.ramp(frame, 12, motion.hero)}>
          <FoundationCheckedLabel slotId="openingConnector" />
        </g>
        {input.approaches.map((approach, index) => {
          return (
            <FoundationApproach
              key={approach.id}
              approach={approach}
              index={index}
              frame={frame}
              accent={accent}
              showTrait={input.showDistinctTraits}
            />
          );
        })}
        <FoundationBase
          {...remainingProps}
          input={input}
          frame={frame}
          accent={accent}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
