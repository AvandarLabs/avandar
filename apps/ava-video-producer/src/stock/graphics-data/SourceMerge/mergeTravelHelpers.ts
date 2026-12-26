import { Motion } from "../../../motion";
import { cubicPoint } from "../../graphics-common/cubicPoint";
import type { Point } from "../../graphics-common/graphicCommon.types";

/** Samples along one source curve; dense enough to stay on its centerline. */
const SAMPLES = 64;

/**
 * Points along the same cubic `Curve` draws for a source edge. The bright
 * front and the traveling dot both read these samples, so the dot is the
 * front's tip on every frame.
 */
export function makeMergeCurveSamples({
  from,
  to,
  tension,
}: Readonly<{ from: Point; to: Point; tension: number }>): Point[] {
  const first = {
    x: Motion.mix({ t: tension, from: from.x, to: to.x }),
    y: from.y,
  };
  const second = {
    x: Motion.mix({ t: 1 - tension, from: from.x, to: to.x }),
    y: to.y,
  };
  return Array.from({ length: SAMPLES + 1 }, (_, step) => {
    return cubicPoint({
      a: from,
      b: first,
      c: second,
      d: to,
      t: step / SAMPLES,
    });
  });
}

function _getLengths(samples: readonly Point[]): number[] {
  return samples.slice(1).map((point, index) => {
    return Math.hypot(point.x - samples[index].x, point.y - samples[index].y);
  });
}

/** The point at one arc-length progress along the sampled curve. */
export function getMergePointAtProgress({
  samples,
  progress,
}: Readonly<{ samples: readonly Point[]; progress: number }>): Point {
  const lengths = _getLengths(samples);
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const target = Math.min(total, Math.max(0, progress * total));
  let walked = 0;
  const found = lengths.findIndex((length) => {
    walked += length;
    return target <= walked;
  });
  const segment = found === -1 ? lengths.length - 1 : found;
  const start = lengths.slice(0, segment).reduce((sum, length) => {
    return sum + length;
  }, 0);
  const length = lengths[segment];
  const t = length === 0 ? 0 : Math.min(1, (target - start) / length);
  return {
    x: Motion.mix({ t, from: samples[segment].x, to: samples[segment + 1].x }),
    y: Motion.mix({ t, from: samples[segment].y, to: samples[segment + 1].y }),
  };
}

/** The sampled curve's path up to one progress, ending at its tip. */
export function getMergeSubpath({
  samples,
  progress,
}: Readonly<{ samples: readonly Point[]; progress: number }>): string {
  const tip = getMergePointAtProgress({ samples, progress });
  const lengths = _getLengths(samples);
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const target = Math.min(total, Math.max(0, progress * total));
  let walked = 0;
  const points = samples.filter((_, index) => {
    if (index === 0) {
      return true;
    }
    walked += lengths[index - 1];
    return walked < target;
  });
  return [...points, tip]
    .map((point, index) => {
      return `${index === 0 ? "M" : "L"}${point.x} ${point.y}`;
    })
    .join(" ");
}
