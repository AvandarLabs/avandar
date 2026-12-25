import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BADGE } from "./catchmentPlaces.constants";
import { SquareBadge } from "./SquareBadge";
import type { LineBackground } from "../../primitives/useQuietLineColor/useQuietLineColor";
import type { HomeMark } from "./getMarkFromHome";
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
  mark: HomeMark;
  isHatched: boolean;
};

/** The heaviest line of a mark, so that marks of two rows stay apart. */
const HEAVIEST_MARK = 3;
const HEAVIEST_OUTLINE = 2;

/**
 * The shape around a home's number. It is round and quiet at first, round in
 * the accent for a home inside, and square for a home outside, so that the
 * two can be told apart without color.
 */
export function BadgeOutline({
  x,
  y,
  radius = BADGE.radius,
  freeLine = Infinity,
  accent,
  on,
  mark,
  isHatched,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const fill = useCopyFill();
  const quiet = useQuietLineColor({ accent, on });
  const hairline = useCappedStroke("hairline");
  const emphasis = useCappedStroke("emphasis");
  const thin = Math.min(hairline, HEAVIEST_OUTLINE, freeLine);
  const thick = Math.min(emphasis, HEAVIEST_MARK, freeLine);
  return mark === "outside" ? (
    <SquareBadge {...{ x, y, radius, freeLine, isHatched }} />
  ) : (
    <SteadyShape
      shape={{ kind: "circle", cx: x, cy: y, r: radius }}
      profile={sketch.shape}
      fill={fill}
      stroke={mark ? accent : quiet}
      strokeWidth={mark ? thick : thin}
    />
  );
}
