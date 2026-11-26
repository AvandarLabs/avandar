import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FractionCheckedLabel } from "./FractionCheckedLabel";
import { FractionDesk } from "./FractionDesk";
import { getFractionMaterialTranslationTextSlots } from "./getFractionMaterialTranslationTextSlots/getFractionMaterialTranslationTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FractionMaterialTranslation.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** Three physical operations preserve one exact supplied fraction. */
export function FractionMaterialTranslation({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getFractionMaterialTranslationTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <FractionCheckedLabel slotId="lessonLabel" />
        {input.showFractionNotation ? (
          <FractionCheckedLabel slotId="fractionNotation" />
        ) : undefined}
        {input.representations.map((representation, index) => {
          return (
            <FractionDesk
              key={representation.id}
              representation={representation}
              index={index}
              input={input}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <FractionCheckedLabel slotId="caption" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
