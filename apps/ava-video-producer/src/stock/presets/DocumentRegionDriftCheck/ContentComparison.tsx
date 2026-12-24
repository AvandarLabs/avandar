import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ComparisonTags } from "./ComparisonTags/ComparisonTags";
import { ComparisonTagsShared } from "./ComparisonTags/ComparisonTagsShared";
import { SAVED_PAGE_BOUNDS } from "./DocumentPageGeometry.constants";
import {
  ordinalMessage,
  pageMessage,
} from "./DocumentRegionDriftCheck.controls";
import { DocumentRegionFitBounds } from "./DocumentRegionFitBounds";
import { ReviewLatch } from "./ReviewLatch/ReviewLatch";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

const PAGE_FIT = {
  slotId: "saved.page",
  fieldPath: ["saved", "page"],
  // The caption starts at the page outline's stroke centerline.
  bounds: SAVED_PAGE_BOUNDS,
};

function useDetectorOrdinalFit(input: Input) {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const x = ComparisonTagsShared.x + ComparisonTagsShared.width;
  const footerBounds = DocumentRegionFitBounds.getFooterBounds({
    input,
    stroke,
  });
  return {
    slotId: "current.detectorOrdinal",
    fieldPath: ["current", "detectorOrdinal"],
    bounds: { ...footerBounds, x, width: STOCK_TEXT_CANVAS.width - x },
  };
}

/** Exact strings determine matching independently of the detector's ordinal. */
export function ContentComparison({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const savedPageFit: TextFitHint = {
    ...PAGE_FIT,
    unsupportedGeometry: sketch.box.roughness > 0 ? "rough-box" : undefined,
  };
  const headerMatch = input.saved.header === input.current.header,
    fingerprintMatch = input.saved.fingerprint === input.current.fingerprint;
  const matched = headerMatch && fingerprintMatch;
  const ordinalCaption = `${ordinalMessage.message}: ${input.current.detectorOrdinal}`;
  const ordinalFit = useDetectorOrdinalFit(input);
  return (
    <g
      data-header-match={headerMatch}
      data-fingerprint-match={fingerprintMatch}
      data-outcome={matched ? "matched" : "review"}
    >
      <ComparisonTags input={input} frame={frame} accent={accent} />
      <ReviewLatch
        input={input}
        frame={frame}
        accent={accent}
        matched={matched}
      />
      <LabelSlots
        fits={[savedPageFit]}
        labels={[
          [`${pageMessage.message}: ${input.saved.page}`, 52, 360, 280, 12, 1],
        ]}
      />
      {input.showDetectorOrdinal ? (
        <LabelSlots
          labels={[[ordinalCaption, 508, 480, 400, 12, 2]]}
          fits={[ordinalFit]}
        />
      ) : undefined}
    </g>
  );
}
