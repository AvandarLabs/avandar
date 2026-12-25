import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BADGE } from "./samplePlaces.constants";
import type { LineBackground } from "../../primitives/useQuietLineColor/useQuietLineColor";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  radius?: number;
  /** The heaviest line that the number inside leaves free, if there is one. */
  freeLine?: number;
  accent: string;
  /** What it lies on. */
  on: LineBackground;
  isRinged: boolean;
};

/** The heaviest ring, so that the rings of two rows stay apart. */
const HEAVIEST_RING = 3;
const HEAVIEST_OUTLINE = 2;

/** The circle around a site's number: quiet, or a ring in the accent. */
export function BadgeOutline({
  x,
  y,
  radius = BADGE.radius,
  freeLine = Infinity,
  accent,
  on,
  isRinged,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const fill = useCopyFill();
  const quiet = useQuietLineColor({ accent, on });
  const hairline = useCappedStroke("hairline");
  const emphasis = useCappedStroke("emphasis");
  const thin = Math.min(hairline, HEAVIEST_OUTLINE, freeLine);
  const thick = Math.min(emphasis, HEAVIEST_RING, freeLine);
  return (
    <SteadyShape
      shape={{ kind: "circle", cx: x, cy: y, r: radius }}
      profile={sketch.shape}
      fill={fill}
      stroke={isRinged ? accent : quiet}
      strokeWidth={isRinged ? thick : thin}
    />
  );
}
