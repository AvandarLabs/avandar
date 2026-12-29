import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { Destination } from "./Destination";
import { MergeNode } from "./MergeNode";
import { OutputEdge } from "./OutputEdge";
import { SourceMergeHeading } from "./SourceMergeHeading";
import { useMergeLayout } from "./useMergeLayout";
import type { Props } from "./SourceMerge.types";
import type { ReactNode } from "react";

/** Renders SourceMerge within the authored stock graphics. */
export function SourceMerge({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { margin } = useMergeLayout();
  return (
    <g>
      <MergeNode frame={frame} accent={accent} />
      <SourceMergeHeading {...{ input, frame, accent, tokens }} />
      <OutputEdge
        frame={frame}
        accent={accent}
        showPackets={input.showPackets}
      />
      <Destination input={input} frame={frame} accent={accent} />
      <Text
        role="pill"
        x={GRAPHIC_WIDTH - margin}
        y={552}
        anchor="end"
        fit={{
          slotId: "displayCopy.conceptualDataFlow",
          fieldPath: ["displayCopy", "conceptualDataFlow"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["source-merge"].conceptualDataFlow,
        })}
      </Text>
    </g>
  );
}
