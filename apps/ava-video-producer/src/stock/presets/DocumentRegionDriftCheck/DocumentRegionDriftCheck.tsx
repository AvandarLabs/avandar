import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContentComparison } from "./ContentComparison";
import { getDocumentDriftTextSlots } from "./getDocumentDriftTextSlots/getDocumentDriftTextSlots";
import { RegionPage } from "./RegionPage";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";
/** Exact saved locator and authored current comparison content. */
export type Props = GraphicProps & { input: Input };
const CAPTION_SLOT_IDS = [
  "copy.context",
  "copy.source",
  "copy.result",
  "labels.saved",
  "labels.current",
  "labels.geometry",
] as const;
/** Reopens a fixed page region and latches mismatching content for review. */
export function DocumentRegionDriftCheck({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getDocumentDriftTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.reveal(frame, 0)}>
        <CheckedLabels slots={slots} ids={CAPTION_SLOT_IDS} />
        <RegionPage input={input} frame={frame} accent={accent} side="saved" />
        <RegionPage
          input={input}
          frame={frame}
          accent={accent}
          side="current"
        />
        <ContentComparison input={input} frame={frame} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
