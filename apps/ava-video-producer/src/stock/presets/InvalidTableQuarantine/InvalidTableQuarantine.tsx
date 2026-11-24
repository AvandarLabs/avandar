import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getQuarantineTextSlots } from "./getQuarantineTextSlots";
import { QuarantineContent } from "./QuarantineContent/QuarantineContent";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & {
  input: Input;
};
/** Invalidation closes reads until a whole replacement precedes reopening. */
export function InvalidTableQuarantine(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getQuarantineTextSlots({
    input: props.input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <QuarantineContent {...props} />
    </StockTextSlotsContext.Provider>
  );
}
