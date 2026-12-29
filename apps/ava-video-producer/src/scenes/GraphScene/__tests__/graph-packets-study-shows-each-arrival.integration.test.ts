import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEME_IDS,
  drawFrames,
  getFrameRange,
  getOpacity,
  getStyle,
  getTheme,
  makeSource,
  readPlan,
} from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import { getGap, type Ink } from "./graphInk.fixtures";
import {
  getArrivals,
  getArrowheads,
  getCards,
  getGraphMarkup,
  getLabels,
  getLines,
  getPackets,
} from "./graphPicture.fixtures";
import type { Point } from "../../layout/SceneGeometry";

const plan = readPlan({ path: "vocabulary/graph-packets" });

/** Each packet of the study, in the order they set out. */
const TRIPS = [
  { key: "rows-a-0", line: 0, start: 48, arrival: 70, card: "Workspace" },
  { key: "query-0", line: 2, start: 77, arrival: 103, card: "Sources" },
  { key: "rows-b-0", line: 1, start: 112, arrival: 133, card: "Workspace" },
  { key: "publish-0", line: 3, start: 143, arrival: 166, card: "Dashboard" },
] as const;

const WORDS = [
  "Sources",
  "Spreadsheet",
  "CSV export",
  "Form responses",
  "Database table",
  "Workspace",
  "Cases",
  "Visits",
  "Facilities",
  "Districts",
  "Dashboard",
  "A shared view of the model",
];

/** How far a point stands off the straight line through two others. */
function _getDistanceFromLine({
  point,
  start,
  end,
}: Readonly<{ point: Point; start: Point; end: Point }>): number {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  return Math.abs(
    ((end.x - start.x) * (point.y - start.y) -
      (end.y - start.y) * (point.x - start.x)) /
      length,
  );
}

function _getCompleteCardWords(root: Element): string[] {
  return Array.from(root.querySelectorAll("article *"))
    .filter((element) => {
      const { transform = "translate(0.00px, 0.00px)" } = getStyle(element);
      return (
        element.children.length === 0 &&
        element.textContent &&
        getOpacity(element) > 0.999 &&
        transform === "translate(0.00px, 0.00px)"
      );
    })
    .map((element) => {
      return element.textContent!;
    });
}

function _isNear({
  ink,
  card,
  reach,
}: Readonly<{ ink: Ink; card: Ink; reach: number }>): boolean {
  return getGap({ a: ink, b: card }) <= reach;
}

test("every packet is at least 18 px with its rim and rides its line from start to arrival", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    TRIPS.forEach(({ line, start, arrival }) => {
      const frames = getFrameRange({ from: start, to: arrival });
      drawFrames({ plan, frames, source: makeSource({ themeId }) }).forEach(
        (root, frame) => {
          const label = `${themeId} f${frame}`;
          const packets = getPackets(root);
          if (frame === start || frame === arrival) {
            assert.equal(packets.length, 0, label);
            return;
          }
          assert.equal(packets.length, 1, label);
          const [{ diameter, middle }] = packets;
          assert.ok(diameter >= 17.95, `${label}: ${diameter} px`);
          const distance = _getDistanceFromLine({
            point: middle,
            ...getLines(root)[line],
          });
          assert.ok(distance <= 2, `${label}: ${distance} off its line`);
        },
      );
    });
  });
});

test("the packet on the bottom line moves toward Sources on every frame", () => {
  const frames = getFrameRange({ from: 78, to: 102 });
  const places = Array.from(drawFrames({ plan, frames }).values()).map(
    (root) => {
      return getPackets(root)[0].middle.x;
    },
  );
  places.slice(1).forEach((x, index) => {
    assert.ok(x < places[index], `f${frames[index + 1]}: ${x}`);
  });
});

test("a packet is shown to arrive on its frame, at the card that gets it, and not before", () => {
  TRIPS.forEach(({ key, line, arrival, card }) => {
    const frames = [arrival - 1, arrival - 0.25, arrival, arrival + 1];
    const drawn = drawFrames({ plan, frames });
    [arrival - 1, arrival - 0.25].forEach((frame) => {
      assert.ok(!getArrivals(drawn.get(frame)!).has(key), `${key} f${frame}`);
    });
    [arrival, arrival + 1].forEach((frame) => {
      const root = drawn.get(frame)!;
      const shown = getArrivals(root).get(key);
      assert.ok(shown, `${key}: nothing at f${frame}`);
      assert.ok(shown.opacity >= 0.9, `${key} f${frame}: ${shown.opacity}`);
      const cards = getCards(root);
      assert.ok(_isNear({ ink: shown.ink, card: cards.get(card)!, reach: 0 }));
      // On its own line, not anywhere else along the card's edge.
      const { start } = getLines(root)[line];
      const middle = (shown.ink.top + shown.ink.bottom) / 2;
      assert.ok(Math.abs(middle - start.y) <= 1, `${key}: ${middle}`);
    });
  });
});

test("the packet to Dashboard stays clear of the word and of the arrowhead", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const source = makeSource({ themeId });
    const theme = getTheme(source);
    const frames = getFrameRange({ from: 143, to: 166, step: 0.25 });
    drawFrames({ plan, frames, source }).forEach((root, frame) => {
      const [label] = getLabels({ root, theme });
      const [arrowhead] = getArrowheads(root);
      assert.equal(label.text, "publishes");
      getPackets(root).forEach(({ ink }) => {
        const gaps = [label.pill, label.words, arrowhead].map((other) => {
          return getGap({ a: ink, b: other });
        });
        assert.ok(Math.min(...gaps) >= 0, `${themeId} f${frame}: ${gaps}`);
      });
    });
  });
});

test("all words in the cards stand complete before the first packet, also at a slow tempo", () => {
  [1, 0.8].forEach((tempo) => {
    const source = makeSource({ semantic: { motion: { tempo } } });
    const root = drawFrames({ plan, frames: [47], source }).get(47)!;
    assert.deepEqual(_getCompleteCardWords(root), WORDS, `tempo ${tempo}`);
    assert.equal(getPackets(root).length, 0);
  });
});

test("nothing moves from f180 on and the last arrival stays lit", () => {
  const frames = getFrameRange({ from: 180, to: 209 });
  const drawn = Array.from(drawFrames({ plan, frames }).values());
  drawn.forEach((root, index) => {
    // Compared here, because a failed comparison of markup prints all of it.
    const isSame = getGraphMarkup(root) === getGraphMarkup(drawn[0]);
    assert.ok(isSame, `f${frames[index]}`);
  });
  assert.deepEqual(Array.from(getArrivals(drawn[0]).keys()), ["publish-0"]);
});

test("each packet and its arrival are the only thing on the way", () => {
  // Each lit port is dark again before the port of the next arrival lights.
  TRIPS.forEach(({ key, arrival }) => {
    const root = drawFrames({ plan, frames: [arrival] }).get(arrival)!;
    assert.deepEqual(Array.from(getArrivals(root).keys()), [key]);
  });
});
