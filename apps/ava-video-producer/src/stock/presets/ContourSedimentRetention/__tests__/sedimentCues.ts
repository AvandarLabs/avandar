import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { getInkBox, getMarkedShapes } from "./SedimentPaint";
import type { Input } from "../ContourSedimentRetention.schema";
import type { SedimentFacts } from "./sedimentStage";

/** The end of the slope, where the catchment's exit stands. */
export const EXIT_X = 750;
/** The treatment's uphill face once it is seated. */
const FACE_X = 510;
/** Left edges of the retained and the exported column. */
const COLUMNS = { retained: 345, exported: 645 } as const;

/** The first frame of each text, or undefined for never. */
type TextCues = {
  /** The treatment's caption. */
  caption: number | undefined;
  /** What the retained column counts, and its mass. */
  retainedName: number | undefined;
  retainedAmount: number | undefined;
  /** What the exported column counts, and its mass. */
  exportedName: number | undefined;
  exportedAmount: number | undefined;
  /** All three masses in one line. */
  balance: number | undefined;
};

/** What the four amounts of one input read, and the mass that leaves. */
type SedimentAmounts = {
  exportedKg: number;
  mobilized: string;
  retained: string;
  exported: string;
  balance: string;
};

/** The first frame of each thing a clip shows, or undefined for never. */
type SedimentCues = TextCues & {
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

/** When each text of a clip first shows, each amount by its own column. */
function _getTextCues({
  input,
  getFirst,
}: Readonly<{
  input: Input;
  getFirst: (isShown: (facts: SedimentFacts) => boolean) => number | undefined;
}>): TextCues {
  const { intervention, copy } = input;
  const amounts = getAmountsFromInput(input);
  // Two columns can show the same amount, so its place tells which it is.
  const getTextFrame = ({
    text,
    column,
  }: Readonly<{ text: string; column?: keyof typeof COLUMNS }>) => {
    return getFirst(({ drawn }) => {
      return drawn.texts.some(({ label, left }) => {
        return (
          label === text && (!column || Math.abs(left - COLUMNS[column]) < 1)
        );
      });
    });
  };
  return {
    caption: getTextFrame({ text: intervention.label }),
    retainedName: getTextFrame({ text: copy.retained, column: "retained" }),
    retainedAmount: getTextFrame({
      text: amounts.retained,
      column: "retained",
    }),
    exportedName: getTextFrame({ text: copy.exported, column: "exported" }),
    exportedAmount: getTextFrame({
      text: amounts.exported,
      column: "exported",
    }),
    balance: getTextFrame({ text: amounts.balance }),
  };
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
  return {
    ..._getTextCues({ input, getFirst }),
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
    cleared: getFirst(({ drawn, sedimentInk }) => {
      const line = getMarkedShapes({ frame: drawn, marker: "data-exit" });
      const lineEnd = Math.max(
        ...line.map(getInkBox).map(prop("right")),
        EXIT_X,
      );
      const exported = sedimentInk.filter(({ markers }) => {
        return "data-exported-ribbon" in markers;
      });
      return (
        exported.length > 0 &&
        exported.every((shape) => {
          return getInkBox(shape).left >= lineEnd;
        })
      );
    }),
    arrow: getFirst(prop("hasArrow")),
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
  assert.deepEqual(
    [cues.exportedName, cues.exportedAmount],
    [cleared ?? settled, cleared ?? settled],
    `${context}: the exported amount and its name answer the rear`,
  );
  assert.deepEqual(
    [cues.retainedName, cues.retainedAmount],
    [settled ?? cleared, settled ?? cleared],
    `${context}: the retained amount and its name answer the deposit`,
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
