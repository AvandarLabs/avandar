import { FitText } from "../../primitives/FitText/FitText";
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

const CAPTION_LAYOUTS = [
  {
    fieldPath: ["copy", "context"],
    x: 52,
    y: 40,
    width: 856,
    fontSize: 18,
    maxLines: 2,
  },
  {
    fieldPath: ["copy", "source"],
    x: 52,
    y: 90,
    width: 400,
    fontSize: 12,
    maxLines: 3,
  },
  {
    fieldPath: ["copy", "result"],
    x: 508,
    y: 90,
    width: 400,
    fontSize: 12,
    maxLines: 3,
  },
  {
    fieldPath: ["labels", "saved"],
    x: 52,
    y: 140,
    width: 400,
    fontSize: 14,
    maxLines: 3,
  },
  {
    fieldPath: ["labels", "current"],
    x: 508,
    y: 140,
    width: 400,
    fontSize: 14,
    maxLines: 3,
  },
  {
    fieldPath: ["labels", "geometry"],
    x: 52,
    y: 560,
    width: 856,
    fontSize: 14,
    maxLines: 2,
  },
] as const;

function _getCaptions(
  options: Readonly<{ input: Input; stroke: ResolvedVideoSemantic["stroke"] }>,
) {
  const { input } = options;
  const headingBounds = DocumentRegionFitBounds.getHeadingBounds(options);
  const footerBounds = DocumentRegionFitBounds.getFooterBounds(options);
  return CAPTION_LAYOUTS.map(({ fieldPath, ...layout }) => {
    const [section, field] = fieldPath;
    const text = section === "copy" ? input.copy[field] : input.labels[field];
    return {
      ...layout,
      text,
      fit: {
        slotId: fieldPath.join("."),
        fieldPath,
        bounds: field === "geometry" ? footerBounds : headingBounds,
      },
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
  const captions = _getCaptions({ input, stroke });
  return (
    <g opacity={motion.reveal(frame, 0)}>
      <g>
        {captions.map((caption) => {
          return (
            <FitText
              key={caption.fit.slotId}
              {...caption}
              normalizeWhitespace
              breakLongWords
            />
          );
        })}
      </g>
      <RegionPage input={input} frame={frame} accent={accent} side="saved" />
      <RegionPage input={input} frame={frame} accent={accent} side="current" />
      <ContentComparison input={input} frame={frame} accent={accent} />
    </g>
  );
}
