/** That everything and every word stands clear, and words where they belong. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getDistance,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { PLACED_CASES } from "./cargoCases";
import { INPUTS, LABEL_INPUTS } from "./cargoInputs";
import {
  getInkByData,
  getReceiverBox,
  getWordsBox,
  readFrame,
  themeNames,
  type CargoFrame,
} from "./cargoStage";
import type { Input } from "../AidCargoModeHandoff.schema";

const STAGE: Box = { left: 0, top: 0, right: 960, bottom: 600 };
/** The line everything stands and rolls on. */
const GROUND_Y = 380;
/** The least room between the parked last carrier and whoever waits there. */
const RECEIVER_GAP = 12;

/** Something on a frame, with a name for a failure. */
type Thing = { name: string; box: Box };

function _assertNoOverlap({
  boxes,
  least = 0,
  at,
}: Readonly<{
  boxes: readonly Thing[];
  least?: number;
  at: string;
}>): void {
  boxes.forEach((first, index) => {
    boxes.slice(index + 1).forEach((second) => {
      const gap = getDistance(first.box, second.box);
      const isClear = !isOverlapping(first.box, second.box) && gap >= least;
      assert.ok(isClear, `${first.name} is ${gap} from ${second.name} ${at}`);
    });
  });
}

/** Every text of a frame by its words. */
function _getTexts({ texts }: Readonly<CargoFrame>): Thing[] {
  const numbers = new Map<string, number>();
  return texts.map(({ label }) => {
    const numBefore = numbers.get(label) ?? 0;
    numbers.set(label, numBefore + 1);
    return { name: label, box: getWordsBox({ texts, label, numBefore }) };
  });
}

/** Everything that moves or stands on a frame, apart from words. */
function _getThings(
  drawn: Readonly<CargoFrame>,
): Record<"carriers" | "receivers" | "others", Thing[]> {
  const { ink, equipment, parcels } = drawn;
  const marks = getInkByData({ ink, name: "data-stop-mark" });
  return {
    carriers: drawn.carriers.map(({ id, box }) => {
      return { name: `carrier ${id}`, box };
    }),
    receivers: [{ name: "receiver", box: getReceiverBox(drawn) }],
    others: [
      ...parcels.map(({ id, box }) => {
        return { name: `parcel ${id}`, box };
      }),
      ...equipment.map((box) => {
        return { name: "equipment", box };
      }),
      ...marks.map((box) => {
        return { name: "stop mark", box };
      }),
    ],
  };
}

function _assertAllClear({
  drawn,
  at,
}: Readonly<{ drawn: CargoFrame; at: string }>): void {
  drawn.ink.forEach((part) => {
    const found = `${JSON.stringify(part)} leaves the stage ${at}`;
    assert.ok(isInside(part, STAGE), found);
  });
  const { carriers, receivers, others } = _getThings(drawn);
  _assertNoOverlap({ boxes: carriers, least: 4, at });
  const end = [...carriers.slice(-1), ...receivers];
  _assertNoOverlap({ boxes: end, least: RECEIVER_GAP, at });
  const words = _getTexts(drawn).filter(({ box }) => {
    // The number on a parcel belongs right there.
    return !drawn.parcels.some((parcel) => {
      return isInside(box, parcel.box);
    });
  });
  _assertNoOverlap({ boxes: words, at });
  words.forEach((word) => {
    assert.ok(isInside(word.box, STAGE), `${word.name} is cut ${at}`);
    [...carriers, ...receivers, ...others].forEach((thing) => {
      _assertNoOverlap({ boxes: [word, thing], at });
    });
  });
}

/** Each carrier's words are in the middle under it, right below the road. */
function _assertCarriersNamed({
  drawn: { texts, carriers },
  input,
  at,
}: Readonly<{ drawn: CargoFrame; input: Input; at: string }>): void {
  input.carriers.forEach(({ handoffLabel: label }, index) => {
    if (label === "") {
      return;
    }
    const numBefore = input.carriers
      .slice(0, index)
      .filter(propEq("handoffLabel", label)).length;
    const words = getWordsBox({ texts, label, numBefore });
    const { box } = carriers[index];
    const aside = (words.left + words.right - box.left - box.right) / 2;
    const found = `${label} is ${aside} beside its carrier ${at}`;
    assert.ok(Math.abs(aside) <= 6, found);
    assert.ok(words.top >= GROUND_Y, `${label} is on the road ${at}`);
    assert.ok(words.top <= GROUND_Y + 40, `${label} is far below ${at}`);
  });
}

/** How much of the width of some words is over a thing, however far above. */
function _getWidthOver({
  words,
  thing,
}: Readonly<{ words: Box; thing: Box }>): number {
  const left = Math.max(words.left, thing.left);
  const right = Math.min(words.right, thing.right);
  return Math.max(0, right - left);
}

/**
 * The receiving label is right over the person who receives the load, both
 * ways: the person is under the words, and the words are not over the last
 * carrier instead.
 */
function _assertReceiverNamed({
  drawn,
  label,
  at,
}: Readonly<{ drawn: CargoFrame; label: string; at: string }>): void {
  const receiver = getReceiverBox(drawn);
  const words = getWordsBox({ texts: drawn.texts, label });
  const last = drawn.carriers[drawn.carriers.length - 1].box;
  const [overReceiver, overCarrier] = [receiver, last].map((thing) => {
    return _getWidthOver({ words, thing });
  });
  const narrower = Math.min(
    words.right - words.left,
    receiver.right - receiver.left,
  );
  const share = overReceiver / narrower;
  assert.ok(share >= 0.9, `${share} of the receiver is under its label ${at}`);
  assert.ok(
    overCarrier < overReceiver,
    `the receiving label is ${overCarrier} over the last carrier ${at}`,
  );
  const middle = (words.left + words.right) / 2;
  const beside = middle - (receiver.left + receiver.right) / 2;
  assert.ok(
    Math.abs(beside) <= 20,
    `the receiving label is ${beside} off ${at}`,
  );
  const gap = receiver.top - words.bottom;
  assert.ok(gap >= 4 && gap <= 48, `the receiving label is ${gap} off ${at}`);
}

/** Every cue of the clip, and some frames between them. */
const FRAMES = [
  12, 33, 42, 48, 53, 62, 73, 84, 85, 94, 100, 105, 117, 129, 140, 150,
];

PLACED_CASES.forEach(({ name, themeName, input }) => {
  test(`carriers, people and words stand clear of each other: ${name}`, () => {
    FRAMES.forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input });
      _assertAllClear({ drawn, at: `on f${frame}` });
    });
  });

  test(`names stand under their carriers and at the receiver: ${name}`, () => {
    FRAMES.forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input });
      const at = `on f${frame}`;
      _assertCarriersNamed({ drawn, input, at });
      _assertReceiverNamed({ drawn, label: input.receivingLabel, at });
    });
  });
});

/** The lines that the receiving label is painted in. */
function _getReceivingLines({
  themeName,
  input,
}: Readonly<{ themeName?: string; input: Input }>): string[] {
  const { texts } = readFrame({ frame: 150, themeName, input });
  const text = texts.find(({ label }) => {
    return label === input.receivingLabel;
  });
  assert.ok(text, "the receiving label is not on screen");
  return text.lines.map((line) => {
    return line.text ?? "";
  });
}

test("labels of any length lose no letter", () => {
  Object.entries(LABEL_INPUTS).forEach(([name, input]) => {
    const letters = _getReceivingLines({ input }).join("");
    assert.equal(
      letters.replaceAll(" ", ""),
      input.receivingLabel.replaceAll(" ", ""),
      name,
    );
  });
});

themeNames.forEach((themeName) => {
  test(`words of a usual length are never broken: ${themeName}`, () => {
    ["default", "whole words"].forEach((name) => {
      const input = INPUTS[name];
      const words = _getReceivingLines({ themeName, input })
        .join(" ")
        .split(/\s+/);
      assert.deepEqual(words, input.receivingLabel.split(" "), name);
    });
  });
});
