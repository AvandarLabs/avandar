import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvidenceContent } from "./EvidenceContent";
import { getEvidenceTextSlots } from "./getEvidenceTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** Type decisions retain every source string and never imply numeric safety. */
export function LateTypeEvidence(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getEvidenceTextSlots({
    input: props.input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <EvidenceContent {...props} />
    </StockTextSlotsContext.Provider>
  );
}
