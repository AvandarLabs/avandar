import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  STONE_BUND_PATHS,
  VEGETATED_STRIP_PATHS,
} from "./ContourTreatment.constants";
import { TreatmentPart } from "./TreatmentPart";
import type { Input } from "../ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = {
  kind: Input["intervention"]["kind"];
  /** Its top left corner on the canvas. */
  position: { x: number; y: number };
  accent: string;
};

/**
 * The barrier the steward sets into the slope: a planted strip or a stone
 * bund. Both are equally wide, stand equally high and meet the slope over the
 * same stretch, so the sediment behaves alike at either.
 */
export function ContourTreatment({
  kind,
  position,
  accent,
}: Readonly<Props>): ReactNode {
  const { inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const isBund = kind === "stone-bund";
  return (
    <g
      data-treatment={kind}
      transform={`translate(${position.x} ${position.y})`}
    >
      {(isBund ? STONE_BUND_PATHS : VEGETATED_STRIP_PATHS).map((d) => {
        return (
          <TreatmentPart
            key={d}
            d={d}
            fill={isBund ? inactive : accent}
            stroke={accent}
          />
        );
      })}
    </g>
  );
}
