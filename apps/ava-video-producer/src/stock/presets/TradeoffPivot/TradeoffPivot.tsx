import { DrawPath } from "../../graphics-common/DrawPath";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTradeoffTextSlots } from "./getTradeoffTextSlots";
import { TradeoffCopy } from "./TradeoffCopy/TradeoffCopy";
import { TradeoffLeaf } from "./TradeoffLeaf/TradeoffLeaf";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./TradeoffPivot.schema";
import type { ReactNode } from "react";
/** Frame-controlled qualitative tradeoff with an authored priority. */
export type Props = GraphicProps & { input: Input };
/**
 * One qualitative choice holds its benefits, concessions and authored priority.
 */
export function TradeoffPivot({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getTradeoffTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <TradeoffCopy {...{ frame, accent, input }} />
        <DrawPath
          d="M480 152 V498"
          frame={frame}
          at={18}
          color={accent}
          width={3}
        />
        <TradeoffLeaf {...{ frame, accent, input }} side="gain" />
        <TradeoffLeaf {...{ frame, accent, input }} side="concession" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
