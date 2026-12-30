import { prop } from "@avandar/utils";
import {
  getAliquotSchedule,
  getTransferProgress,
  type AliquotSchedule,
} from "./aliquotScheduleHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./SpecimenAliquotBalance.schema";

/** A painted transfer volume and its distinct labels across the loop. */
export type AnimatedVolume = {
  value: number;
  text: string;
  witnesses: readonly string[];
};

type TransferAnimation = {
  schedule: AliquotSchedule;
  aliquots: readonly AnimatedVolume[];
  transferred: AnimatedVolume;
  remainder: AnimatedVolume;
};

function _getSum(values: readonly number[]): number {
  return values.reduce((total, value) => {
    return total + value;
  }, 0);
}

function _getFigure(tenths: number): string {
  return (tenths / 10).toFixed(1);
}

/** A volume with every figure its label passes between two readings. */
function _getAnimatedVolume({
  value,
  tenths,
  range: [from, to],
}: Readonly<{
  value: number;
  tenths: number;
  range: readonly [number, number];
}>): AnimatedVolume {
  return {
    value,
    text: _getFigure(tenths),
    witnesses: Array.from({ length: to - from + 1 }, (_, index) => {
      return _getFigure(from + index);
    }),
  };
}

/**
 * Levels and figures of every tube at one frame, with the schedule they
 * follow, for `SpecimenAliquotBalance`. The levels keep the exact volumes.
 * The figures all come from the children's volumes rounded to tenths, so the
 * sum and the remainder that are painted always add up.
 */
export function getAliquotAnimation({
  input,
  frame,
  motion,
}: Readonly<{
  input: Input;
  frame: number;
  motion: VideoMotion;
}>): TransferAnimation {
  const schedule = getAliquotSchedule({
    numChildren: input.aliquots.length,
    motion,
  });
  const values = input.aliquots.map(({ volume }, index) => {
    const transfer = schedule.transfers[index];
    return volume * getTransferProgress({ transfer, frame, motion });
  });
  const tenths = values.map((value) => {
    return Math.round(value * 10);
  });
  const parentTenths = input.parent.volume * 10;
  const allTenths = 10 * _getSum(input.aliquots.map(prop("volume")));
  return {
    schedule,
    aliquots: input.aliquots.map(({ volume }, index) => {
      return _getAnimatedVolume({
        value: values[index],
        tenths: tenths[index],
        range: [0, volume * 10],
      });
    }),
    transferred: _getAnimatedVolume({
      value: _getSum(values),
      tenths: _getSum(tenths),
      range: [0, allTenths],
    }),
    remainder: _getAnimatedVolume({
      value: Math.max(0, input.parent.volume - _getSum(values)),
      tenths: parentTenths - _getSum(tenths),
      range: [parentTenths - allTenths, parentTenths],
    }),
  };
}
