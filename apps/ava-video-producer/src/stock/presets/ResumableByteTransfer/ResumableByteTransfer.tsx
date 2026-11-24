import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getByteTransferTextSlots } from "./getByteTransferTextSlots";
import { TransferContent } from "./TransferContent/TransferContent";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ResumableByteTransfer.schema";
import type { ReactNode } from "react";
/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };
/**
 * Confirm a prefix, interrupt one segment, then resume at its durable offset.
 */
export function ResumableByteTransfer({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getByteTransferTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <TransferContent input={input} frame={frame} accent={accent} />
    </StockTextSlotsContext.Provider>
  );
}
