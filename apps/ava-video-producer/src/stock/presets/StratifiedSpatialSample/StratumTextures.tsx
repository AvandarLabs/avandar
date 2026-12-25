import { SketchedShape } from "../../primitives/SketchedShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The prefix of the textures. */
  identity: string;
  accent: string;
};

/** The side of the square that each texture repeats. */
const TILE = 8;
/** The heaviest line, so that a texture never closes into an area. */
const HEAVIEST = 1.5;
/** One texture for each stratum there can be, as paths in one square. */
const TEXTURES = [
  "M-1 1L1 -1M0 8L8 0M7 9L9 7",
  "M0 2h4M4 6h4",
  "M-1 7L1 9M0 0L8 8M7 -1L9 1",
  "M4 0V8",
] as const;

/** The textures that tell strata apart on the map, in the key and the list. */
export function StratumTextures({
  identity,
  accent,
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  return (
    <defs>
      {TEXTURES.map((d, index) => {
        return (
          <pattern
            key={d}
            id={`${identity}-${index}`}
            width={TILE}
            height={TILE}
            patternUnits="userSpaceOnUse"
          >
            <SketchedShape
              shape={{ kind: "path", d }}
              profile={sketch.shape}
              stroke={quiet}
              strokeWidth={strokeWidth}
              strokeOpacity={alpha.dimmed}
            />
          </pattern>
        );
      })}
    </defs>
  );
}
