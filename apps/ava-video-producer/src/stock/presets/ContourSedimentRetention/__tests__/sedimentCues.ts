import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import type { Input } from "../ContourSedimentRetention.schema";
import type { SedimentFacts } from "./sedimentStage";

/** The end of the slope, where the catchment's exit stands. */
export const EXIT_X = 750;
/** The exit's dashed line inks half a unit to either side. */
const EXIT_LINE = 0.5;
/** The treatment's uphill face once it is seated. */
const FACE_X = 510;

/** What the four amounts of one input read, and the mass that leaves. */
type SedimentAmounts = {
  exportedKg: number;
  mobilized: string;
  retained: string;
  exported: string;
  balance: string;
};

/** The first frame of each thing a clip shows, or undefined for never. */
type SedimentCues = {
  /** The treatment stands where it stays. */
  seated: number | undefined;
  /** The load has left its place. */
  moving: number | undefined;
  /** The deposit rests against the treatment. */
  settled: number | undefined;
  /** The export's front reaches the exit. */
  front: number | undefined;
  /** The export's rear is past the exit's line. */
  cleared: number | undefined;
  arrow: number | undefined;
  /** Each text by what it names. */
  caption: number | undefined;
  retainedAmount: number | undefined;
  exportedAmount: number | undefined;
  balance: number | undefined;
};

/** The amounts as the picture writes them, for the cue and copy suites. */
export function getAmountsFromInput({
  sediment: { mobilizedKg, retainedKg },
  copy: { unit },
}: Readonly<Input>): SedimentAmounts {
  const exportedKg = mobilizedKg - retainedKg;
  return {
    exportedKg,
    mobilized: `${mobilizedKg} ${unit}`,
    retained: `${retainedKg} ${unit}`,
    exported: `${exportedKg} ${unit}`,
    balance: `${mobilizedKg} = ${retainedKg} + ${exportedKg} ${unit}`,
  };
}

/** The first frame a condition holds, after which it must never lapse. */
function _getFirstFrame({
  clip,
  isShown,
}: Readonly<{
  clip: readonly SedimentFacts[];
  isShown: (facts: SedimentFacts) => boolean;
}>): number | undefined {
  const frames = clip.filter(isShown).map(prop("frame"));
  const last = clip[clip.length - 1].frame;
  assert.ok(
    frames.length === 0 || frames.length === last - frames[0] + 1,
    `shown on and off: ${frames}`,
  );
  return frames[0];
}

/**
 * Reads when each thing of a clip first shows, from what is painted. The clip
 * holds every whole frame up to its last one, which must be the finished
 * picture. Both suites that check the order of cause and amount use it.
 */
export function getSedimentCuesFromClip({
  clip,
  input,
}: Readonly<{ clip: readonly SedimentFacts[]; input: Input }>): SedimentCues {
  const rest = clip[clip.length - 1];
  const start = clip[0].sediment[0].right;
  const getFirst = (isShown: (facts: SedimentFacts) => boolean) => {
    return _getFirstFrame({ clip, isShown });
  };
  const getLabelFrame = (text: string) => {
    return getFirst(({ labels }) => {
      return labels.includes(text);
    });
  };
  return {
    seated: getFirst(({ treatment: { left, top } }) => {
      return left === rest.treatment.left && top === rest.treatment.top;
    }),
    moving: getFirst(({ sediment }) => {
      return Math.max(...sediment.map(prop("right"))) > start;
    }),
    settled: getFirst(({ retained }) => {
      return retained?.right === FACE_X;
    }),
    front: getFirst(({ exported }) => {
      return exported !== undefined && exported.right >= EXIT_X;
    }),
    cleared: getFirst(({ exported }) => {
      return exported !== undefined && exported.left >= EXIT_X + EXIT_LINE;
    }),
    arrow: getFirst(prop("hasArrow")),
    caption: getLabelFrame(input.intervention.label),
    retainedAmount: getLabelFrame(input.copy.retained),
    exportedAmount: getLabelFrame(input.copy.exported),
    balance: getLabelFrame(getAmountsFromInput(input).balance),
  };
}

/** Checks that nothing is announced before the picture has shown it. */
export function assertCauseBeforeAmount({
  cues,
  input,
  context,
}: Readonly<{ cues: SedimentCues; input: Input; context: string }>): void {
  const { front, settled, cleared } = cues;
  assert.equal(cues.caption, cues.seated, `${context}: caption`);
  assert.equal(cues.arrow, front, `${context}: the arrow answers the front`);
  assert.equal(
    cues.exportedAmount,
    cleared ?? settled,
    `${context}: the exported amount answers the rear`,
  );
  assert.equal(
    cues.retainedAmount,
    settled ?? cleared,
    `${context}: the retained amount answers the deposit`,
  );
  assert.equal(
    front !== undefined,
    getAmountsFromInput(input).exportedKg > 0,
    `${context}: export`,
  );
  assert.equal(
    settled !== undefined,
    input.sediment.retainedKg > 0,
    `${context}: deposit`,
  );
}
