import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  LONGEST_CARD_ENTRANCE,
  LONGEST_STAGGER,
  LONGEST_STEM_ENTRANCE,
  STEM_AFTER,
  SUBSCRIBERS_AFTER,
  TOPOLOGY_CUE,
} from "./busSchedule";
import type { BusSide } from "./EventBus.types";

/** How far in a part is on its first frame, so that frame is never empty. */
const FIRST_PROGRESS = 0.4;

/** When something enters `EventBus`, and how far in it is. */
export type BusEntrance = Readonly<{
  start: number;
  /** 0 before the start, plainly under way on it and 1 once in place. */
  progress: number;
  /** Opacity for parts that fade in place, stepped when a theme cuts. */
  opacity: number;
}>;

type Options = Readonly<{
  frame: number;
  /** The card or stem that enters. Without one, the bus and its heading. */
  endpoint?: Readonly<{ side: BusSide; index: number; part: "card" | "stem" }>;
}>;

/**
 * The entrance of one part of `EventBus`. The theme sets the length and the
 * stagger, shortened so that every card is connected by f39 and stays so.
 */
export function useBusEntrance({ frame, endpoint }: Options): BusEntrance {
  const motion = GraphicThemeHooks.useGraphicMotion();
  // A theme without tempo and stagger divides zero by zero.
  const step = Math.min(motion.stagger.list || 0, LONGEST_STAGGER);
  const isStem = endpoint?.part === "stem";
  const start =
    TOPOLOGY_CUE +
    (endpoint?.index ?? 0) * step +
    (endpoint?.side === "subscribers" ? SUBSCRIBERS_AFTER : 0) +
    (isStem ? STEM_AFTER : 0);
  const eased = getSteadyProgress({
    frame,
    from: start,
    to:
      start +
      Math.min(
        motion.entrance.duration,
        isStem ? LONGEST_STEM_ENTRANCE : LONGEST_CARD_ENTRANCE,
      ),
    easing: motion.entrance.easing,
  });
  const progress =
    frame < start ? 0 : FIRST_PROGRESS + (1 - FIRST_PROGRESS) * eased;
  const isCut = motion.entranceStyle === "none";
  return {
    start,
    progress,
    opacity: isCut ? Number(frame >= start) : progress,
  };
}
