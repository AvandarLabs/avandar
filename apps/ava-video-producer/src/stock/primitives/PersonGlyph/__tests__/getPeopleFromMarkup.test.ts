import assert from "node:assert/strict";
import test from "node:test";
import { getArmCounts, getPeopleFromMarkup } from "./getPeopleFromMarkup";

const BODY = "M0 -4 V12";
const LEGS = "M0 12 L-7 25 M0 12 L7 25";
const LEFT_ARM = "M-10 5 L0 0";
const RIGHT_ARM = "M0 0 L10 5";
const BOTH_ARMS = "M-10 5 L0 0 L10 5";

/** The arms on a standing person of size 96, twice the glyph's own. */
function _getCounts({
  own,
  added,
}: Readonly<{ own: string; added: string }>): ReturnType<typeof getArmCounts> {
  const figure = [BODY, own, LEGS].join(" ");
  const [person] = getPeopleFromMarkup(
    `<g transform="translate(100 200) scale(2)"><circle cx="0" cy="-14" r="7"/><path d="${figure}"/></g><path d="${added}"/>`,
  );
  return getArmCounts(person);
}

test("an arm that leaves the body counts, wherever its hand is", () => {
  [
    "M100 200 L160 210",
    // Under the body, but with its elbow out.
    "M100 200 L130 240 L100 300",
    // Past the head, which it crosses.
    "M100 200 L110 100",
  ].forEach((added) => {
    const counts = _getCounts({ own: LEFT_ARM, added });
    assert.deepEqual(counts, { clear: 2, apart: 2 }, added);
  });
});

test("an arm that lies along the body does not count", () => {
  [
    // Straight down, and only its hand out to the side.
    "M100 200 V300 L160 303",
    "M100 200 L100 260",
    // Clear of the body, but only below the hip.
    "M100 200 L120 320",
    // Folded on the chest, and up over the face.
    "M100 200 L104 206",
    "M100 200 L104 170",
  ].forEach((added) => {
    const counts = _getCounts({ own: LEFT_ARM, added });
    assert.deepEqual(counts, { clear: 1, apart: 1 }, added);
  });
});

test("an arm that lies on another arm is not apart from it", () => {
  const added = "M100 200 L40 236";
  assert.deepEqual(_getCounts({ own: LEFT_ARM, added }), {
    clear: 2,
    apart: 1,
  });
  assert.deepEqual(_getCounts({ own: RIGHT_ARM, added }), {
    clear: 2,
    apart: 2,
  });
});

test("a third arm counts unless the body hides it", () => {
  const own = BOTH_ARMS;
  assert.equal(_getCounts({ own, added: "M100 200 L160 300" }).clear, 3);
  assert.equal(_getCounts({ own, added: "M100 200 L40 236" }).clear, 3);
  assert.equal(_getCounts({ own, added: "M100 200 V256" }).clear, 2);
});
