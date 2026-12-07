import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContentComparison } from "./ContentComparison";
import { DocumentRegionFitBounds } from "./DocumentRegionFitBounds";
import { RegionPage } from "./RegionPage";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";
/** Exact saved locator and authored current comparison content. */
export type Props = GraphicProps & { input: Input };

const CAPTION_PATHS = [
  ["copy", "context"],
  ["copy", "source"],
  ["copy", "result"],
  ["labels", "saved"],
  ["labels", "current"],
  ["labels", "geometry"],
] as const;

function _getCaptionFits(
  options: Readonly<{ input: Input; stroke: ResolvedVideoSemantic["stroke"] }>,
) {
  const headingBounds = DocumentRegionFitBounds.getHeadingBounds(options);
  const footerBounds = DocumentRegionFitBounds.getFooterBounds(options);
  return CAPTION_PATHS.map((fieldPath) => {
    return {
      slotId: fieldPath.join("."),
      fieldPath,
      bounds: fieldPath[1] === "geometry" ? footerBounds : headingBounds,
    };
  });
}

/** Reopens a fixed page region and latches mismatching content for review. */
export function DocumentRegionDriftCheck({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g opacity={motion.reveal(frame, 0)}>
      <LabelSlots
        labels={[
          [input.copy.context, 52, 40, 856, 18, 2],
          [input.copy.source, 52, 90, 400, 12, 3],
          [input.copy.result, 508, 90, 400, 12, 3],
          [input.labels.saved, 52, 140, 400, 14, 3],
          [input.labels.current, 508, 140, 400, 14, 3],
          [input.labels.geometry, 52, 560, 856, 14, 2],
        ]}
        fits={_getCaptionFits({ input, stroke })}
      />
      <RegionPage input={input} frame={frame} accent={accent} side="saved" />
      <RegionPage input={input} frame={frame} accent={accent} side="current" />
      <ContentComparison input={input} frame={frame} accent={accent} />
    </g>
  );
}
