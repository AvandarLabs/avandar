import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRejectAndReplaceTextSlots } from "./getRejectAndReplaceTextSlots/getRejectAndReplaceTextSlots";
import { SelectionCriterion } from "./SelectionCriterion/SelectionCriterion";
import { SelectionOption } from "./SelectionOption/SelectionOption";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RejectAndReplace.schema";
import type { ReactNode } from "react";

/** Frame-controlled replacement of one authored selection. */
export type Props = GraphicProps & { input: Input };

/** A rejected proposal leaves a central slot for its authored replacement. */
export function RejectAndReplace({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getRejectAndReplaceTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <SelectionCriterion frame={frame} accent={accent} input={input} />
        <SelectionOption
          frame={frame}
          input={input}
          accent={accent}
          isReplacement={false}
        />
        <SelectionOption
          frame={frame}
          input={input}
          accent={accent}
          isReplacement
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
