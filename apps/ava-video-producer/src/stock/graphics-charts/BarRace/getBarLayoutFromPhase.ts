import { Motion } from "../../../motion";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import type {
  GetBarRaceValueStateOptions,
  GetBarRaceValueStateResult,
} from "./BarRace.types";

/** Returns the bar's interpolated value and row position. */
export function getBarPoseFromProgress({
  t,
  enter,
  bar,
}: Readonly<Pick<GetBarRaceValueStateOptions, "t" | "enter" | "bar">>): Pick<
  GetBarRaceValueStateResult,
  "value" | "y"
> {
  const value =
    Motion.mix({
      t,
      from: bar.start,
      to: bar.end,
    }) * enter;
  const y =
    175 +
    Motion.mix({
      t,
      from: bar.from,
      to: bar.to,
    }) *
      77;
  return { value, y };
}

/** Supplies BarRace with frame-specific rendering geometry or progress. */
export function getBarLayoutFromPhase({
  accent,
  tokens,
  t,
  enter,
  bar,
  i,
}: Readonly<GetBarRaceValueStateOptions>): GetBarRaceValueStateResult {
  const { value, y } = getBarPoseFromProgress({ t, enter, bar });
  const barColor =
    i === 0
      ? accent
      : getContentColorFromValue({
          value: bar.color,
          options: { tokens, accent },
        });
  return { value, y, barColor };
}
