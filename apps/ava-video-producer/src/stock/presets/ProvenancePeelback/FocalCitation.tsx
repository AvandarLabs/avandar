import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCitationTargetFromSource } from "./getCitationTargetFromSource";
import { getPeelbackScheduleFromMotion } from "./getPeelbackScheduleFromMotion";
import {
  CLAIM,
  SELECTED_PLACE,
} from "./getSourceSheetGeometryFromSelectionAndFrame";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode } from "react";

type Props = {
  selected: Input["sources"][number];
  showLocators: boolean;
  frame: number;
  accent: string;
};

/**
 * Ties the claim to the cited passage: a line across the gutter, level with
 * the passage, that ends at the sheet's border.
 */
export function FocalCitation({
  selected,
  showLocators,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { link } = getPeelbackScheduleFromMotion(motion);
  const y = SELECTED_PLACE.y + getCitationTargetFromSource(selected).y;
  const start = CLAIM.settled.x + CLAIM.width;
  const { easing } = motion.entrance;
  // The first stretch shows on the cue, and the rest runs on from there.
  const end = Motion.mix({
    t: getSteadyProgress({ frame, ...link, easing }),
    from: Motion.mix({
      t: tokens.alpha.ghost,
      from: start,
      to: SELECTED_PLACE.x,
    }),
    to: SELECTED_PLACE.x,
  });
  return (
    <g
      data-focal-citation="authored"
      data-source-id={selected.id}
      data-excerpt={selected.excerpt}
      data-locator={showLocators ? selected.locator : undefined}
    >
      {frame >= link.from ? (
        <SteadyShape
          shape={{ kind: "path", d: `M${start} ${y}H${end}` }}
          profile={tokens.sketch.shape}
          data-citation-link="selected-passage"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.hairline)}
        />
      ) : undefined}
    </g>
  );
}
