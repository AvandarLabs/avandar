/** Nothing painted ever lies on a paper, in the lines of every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { isDefined } from "@avandar/utils";
import { assertPapersApart } from "./assertPapersApart";
import { getSharedBox } from "./ballotPaint";
import {
  getBallotFrame,
  INPUTS,
  THEME_SOURCES,
  type BallotFrame,
} from "./ballotStage";

/** Casting, then every other frame of the count, and its last frames. */
const FRAMES = [
  42, 47, 52, 58, 66, 90, 98, 106, 113, 116, 118, 120, 122, 124, 126, 128, 130,
  131, 132, 133, 134, 136, 138, 140, 142, 144, 145, 150,
];

type Picture = { drawn: BallotFrame; label: string };

/** Asserts that papers keep off texts, floors and symbols, outlines too. */
function _assertPapersClear({ drawn, label }: Readonly<Picture>): void {
  const { shapes, headings, tallyPapers, residentPapers } = drawn;
  const lanes = shapes
    .filter(({ markers }) => {
      return "data-tally" in markers || "data-abstentions" in markers;
    })
    .map(({ ink }) => {
      return ink;
    })
    .filter(isDefined);
  [...residentPapers, ...tallyPapers].forEach(({ key, ink }) => {
    [...headings, ...lanes].forEach((other) => {
      assert.ok(!ink || !getSharedBox(ink, other), `${label}: ${key} is on`);
    });
  });
}

/** Asserts that totals count the papers whose IDs are out, and no others. */
function _assertReadableOnceCounted({ drawn, label }: Readonly<Picture>): void {
  const total = drawn.counts.reduce((sum, count) => {
    return sum + count;
  }, 0);
  assert.equal(drawn.paperTexts.length, total, `${label}: a total is off`);
}

Object.keys(THEME_SOURCES).forEach((themeName) => {
  test(`painted papers keep clear of each other and of the lanes: ${themeName}`, () => {
    (["dense", "dense-rows", "mixed", "changed"] as const).forEach((name) => {
      FRAMES.forEach((frame) => {
        const drawn = getBallotFrame({ frame, input: INPUTS[name], themeName });
        const label = `${name} f${frame}`;
        assertPapersApart({ papers: drawn.tallyPapers, label });
        assertPapersApart({ papers: drawn.residentPapers, label });
        _assertPapersClear({ drawn, label });
        _assertReadableOnceCounted({ drawn, label });
      });
    });
  });
});
