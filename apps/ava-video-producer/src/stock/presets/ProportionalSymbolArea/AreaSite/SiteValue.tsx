import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "../areaCues.constants";
import { AreaTag } from "../AreaTag";
import type { AreaPlan, AreaSitePlan } from "../useAreaPlan/useAreaPlan";
import type { ReactNode } from "react";

type Props = { plan: AreaPlan; sitePlan: AreaSitePlan; frame: number };

/** The value of a site in its disc, or beside one that is too small for it. */
export function SiteValue({
  plan: { paint, valueSize, tagSize },
  sitePlan: { site, index, x, y, callout, isValueInside },
  frame,
}: Readonly<Props>): ReactNode {
  const { roughness } = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  // How far a hand-drawn outline reaches into its disc is not measured.
  const isInRoughShape = isValueInside && roughness > 0;
  const place = isValueInside
    ? { x, y, fontSize: valueSize, color: paint.value }
    : { ...callout, fontSize: tagSize, color: paint.tag };
  return (
    <CueFadeIn
      frame={frame}
      cue={AREA_CUES.values}
      last={AREA_CUES.valuesStand - 1}
      step="reveal"
      data-site-value={site.value}
      data-disc-color={isValueInside ? paint.disc : undefined}
      data-value-color={isValueInside ? paint.value : undefined}
    >
      <AreaTag
        {...place}
        text={String(site.value)}
        fit={{
          slotId: `sites.${index}.number`,
          fieldPath: ["sites", index],
          unsupportedGeometry: isInRoughShape ? "rough-shape" : undefined,
        }}
      />
    </CueFadeIn>
  );
}
