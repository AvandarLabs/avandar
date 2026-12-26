import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTexturePath, type SeedTexture } from "./getTexturePath";
import type { SeedPlace } from "../getSeedTransfersFromBalances";
import type { ReactNode } from "react";

type Props = {
  /** Where the seed is or ends, which gives it its look. */
  place: SeedPlace;
  /** The seed for use is not told from the rest before the harvest is split. */
  isWhole?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Markers for both the area and its pattern. */
  marks: Record<`data-${string}`, string>;
};

/** How much of its color the seed for use keeps once the rest is taken. */
const SPENT = 0.45;
const TEXTURES: Partial<Record<SeedPlace, SeedTexture>> = {
  lost: "stripes",
  sown: "ticks",
};
/** The heaviest line of a pattern, as a share of the height of the seed. */
const HEAVIEST = 1 / 7;

/**
 * Seed as a flat area with the color and the pattern of its place. The seed in
 * the places, its parts in the bar at the end and the keys beside the names
 * all use it, so the same seed always looks the same. No seed has no color.
 */
export function SeedBand({
  place,
  isWhole = false,
  marks,
  ...box
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const spent = getColorOver({
    color: color.positive,
    opacity: SPENT,
    behind: color.ground,
  });
  const fills = {
    used: isWhole ? color.positive : spent,
    stored: color.positive,
    lost: color.highlight,
    sown: color.accentAlt,
  };
  const texture = TEXTURES[place];
  const path = texture ? getTexturePath({ ...box, texture }) : "";
  return (
    <>
      <rect {...marks} {...box} fill={box.width > 0 ? fills[place] : "none"} />
      {path ? (
        <g {...marks}>
          <SteadyShape
            shape={{ kind: "path", d: path }}
            profile={sketch.shape}
            stroke={color.ground}
            strokeWidth={Math.min(strokeWidth, box.height * HEAVIEST)}
          />
        </g>
      ) : undefined}
    </>
  );
}
