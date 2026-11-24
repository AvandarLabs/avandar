import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExpectationContent } from "./ExpectationContent/ExpectationContent";
import { getExpectationTextSlots } from "./getExpectationTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";
/** Frame-driven expected/observed string comparison. */
export type Props = GraphicProps & { input: Input };
/** Registers exact expectations while missing observations stay unjudged. */
export function ExpectationOverlayCheck(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getExpectationTextSlots({
    input: props.input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <ExpectationContent {...props} />
    </StockTextSlotsContext.Provider>
  );
}
