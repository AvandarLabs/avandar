import { propEq, propNotEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./DashboardSlotAssembly.schema";
/** Inputs for getWidgetRectFromInput. */
type GetWidgetRectFromInputArguments = SlotOptions & {
  frame: number;
  motion: VideoMotion;
};

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};
type SlotOptions = {
  input: Input;
  widgetId: string;
};
/** Contact ends the featured expansion and unlocks the support sequence. */
export const FEATURE_CONTACT = 72;
/** Guides finish withdrawing after the last possible contact. */
export const GUIDES_END = 117;

/** Each identity gets one reserved slot, independent of its content values. */
export function getWidgetSlotFromInput({
  input,
  widgetId,
}: Readonly<SlotOptions>): Rect {
  const featured = widgetId === input.featuredWidgetId;
  const supporting = input.widgets.filter(
    propNotEq("id", input.featuredWidgetId),
  );
  const position = supporting.findIndex(propEq("id", widgetId));
  const numSupporting = supporting.length;
  if (input.layout === "feature-left") {
    if (featured) {
      return { x: 24, y: 132, width: 396, height: 444 };
    }
    const height = (444 - 8 * (numSupporting - 1)) / numSupporting;
    return { x: 432, y: 132 + position * (height + 8), width: 504, height };
  }
  if (featured) {
    return { x: 24, y: 132, width: 912, height: 198 };
  }
  const width = (912 - 8 * (numSupporting - 1)) / numSupporting;
  return { x: 24 + position * (width + 8), y: 342, width, height: 234 };
}
/** Each panel expands inside its own reservation with a fixed text anchor. */
export function getWidgetRectFromInput({
  input,
  widgetId,
  frame,
  motion,
}: Readonly<GetWidgetRectFromInputArguments>): Rect & {
  minimumHeight: number;
} {
  const slot = getWidgetSlotFromInput({ input, widgetId });
  const featured = widgetId === input.featuredWidgetId;
  const position = input.widgets
    .filter(propNotEq("id", input.featuredWidgetId))
    .findIndex(propEq("id", widgetId));
  const start = featured ? 44 : FEATURE_CONTACT + 1 + 9 * position;
  const end = featured
    ? FEATURE_CONTACT
    : start + Math.max(8, Math.min(20, motion.scale(20)));
  const progress = getSteadyProgress({
    frame,
    from: start,
    to: end,
    easing: motion.travel.easing,
  });
  // Short reservations keep room for three supporting lines before expansion.
  const inset =
    featured && input.layout === "feature-left"
      ? 160
      : slot.height < 150
        ? 8
        : 28;
  const minimumHeight = slot.height - inset;
  return {
    ...slot,
    minimumHeight,
    height: Motion.mix({ t: progress, from: minimumHeight, to: slot.height }),
  };
}
