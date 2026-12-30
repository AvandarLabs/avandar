import {
  getCounterRangeEnvelope,
  type CounterRangeEnvelope,
  type CounterRangeEnvelopeOptions,
} from "./getCounterRangeEnvelope";
import { SceneGeometry } from "./SceneGeometry";

type FitCounterRangeOptions = Omit<CounterRangeEnvelopeOptions, "fontSize"> & {
  width: number;
  maxFontSize: number;
  minFontSize: number;
};

/**
 * Selects the largest integer font size in `[minFontSize, maxFontSize]` where
 * the counter's full formatted range fits within `width`, or undefined.
 */
export function fitCounterRange({
  width,
  maxFontSize,
  minFontSize,
  ...options
}: Readonly<FitCounterRangeOptions>):
  | (CounterRangeEnvelope & { fontSize: number })
  | undefined {
  SceneGeometry.assertFinite({ value: width, name: "counter width" });
  const top = Math.floor(maxFontSize);
  const bottom = Math.ceil(minFontSize);
  const sizes = Array.from(
    { length: Math.max(0, top - bottom + 1) },
    (_, offset) => {
      return top - offset;
    },
  );
  let fitted: (CounterRangeEnvelope & { fontSize: number }) | undefined;
  sizes.some((fontSize) => {
    const envelope = getCounterRangeEnvelope({ ...options, fontSize });
    if (envelope.width <= width) {
      fitted = { ...envelope, fontSize };
      return true;
    }
    return false;
  });
  return fitted;
}
