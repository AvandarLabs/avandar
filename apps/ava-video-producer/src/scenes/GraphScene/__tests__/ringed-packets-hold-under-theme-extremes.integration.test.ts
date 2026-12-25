import assert from "node:assert/strict";
import test from "node:test";
import {
  drawFrame,
  drawFrames,
  getFrameRange,
  getOpacity,
  getTheme,
  makeSource,
  readPlan,
} from "../../TiltedWindowScene/__tests__/windowFilm.fixtures";
import { STOPPED_ROW } from "../../TiltedWindowScene/__tests__/windowThemeRows.fixtures";
import { getGap, type Ink } from "./graphInk.fixtures";
import {
  getArrivals,
  getArrowheads,
  getCards,
  getLabels,
  getLines,
  getPackets,
} from "./graphPicture.fixtures";
import { GRAPH_THEME_ROWS } from "./graphThemeRows.fixtures";

const plan = readPlan({ path: "vocabulary/graph-packets" });
const CARD_NAMES = ["Sources", "Workspace", "Dashboard"];

const TRIPS = [
  { key: "rows-a-0", line: 0, start: 48, arrival: 70, card: "Workspace" },
  { key: "query-0", line: 2, start: 77, arrival: 103, card: "Sources" },
  { key: "rows-b-0", line: 1, start: 112, arrival: 133, card: "Workspace" },
  { key: "publish-0", line: 3, start: 143, arrival: 166, card: "Dashboard" },
];

/** The room for words inside a card, which starts at its padding. */
function _getWordsRoom({
  card,
  padding,
}: Readonly<{ card: Ink; padding: number }>): Ink {
  return {
    left: card.left + padding,
    right: card.right - padding,
    top: card.top + padding,
    bottom: card.bottom - padding,
  };
}

test("under any theme a packet leaves after its cue and arrives on its frame", () => {
  GRAPH_THEME_ROWS.forEach(({ name, source }) => {
    const frames = TRIPS.flatMap(({ start, arrival }) => {
      return [start, start + 0.25, start + 1, arrival - 0.25, arrival];
    });
    const drawn = drawFrames({ plan, frames, source });
    TRIPS.forEach(({ key, start, arrival }) => {
      const getKeys = (frame: number): Array<string | undefined> => {
        return getPackets(drawn.get(frame)!).map((packet) => {
          return packet.key;
        });
      };
      const label = `${name}: ${key}`;
      assert.deepEqual(getKeys(start), [], label);
      [start + 0.25, start + 1, arrival - 0.25].forEach((frame) => {
        assert.deepEqual(getKeys(frame), [key], `${label} f${frame}`);
      });
      assert.deepEqual(getKeys(arrival), [], label);
      assert.ok(!getArrivals(drawn.get(arrival - 0.25)!).has(key), label);
      const shown = getArrivals(drawn.get(arrival)!).get(key);
      assert.ok(shown && shown.opacity >= 0.9, label);
    });
  });
});

test("under any theme a packet meets no word, arrowhead, card or other line", () => {
  GRAPH_THEME_ROWS.forEach(({ name, source }) => {
    const theme = getTheme(source);
    TRIPS.forEach(({ key, line, start, arrival }) => {
      const frames = [
        start + 0.25,
        ...getFrameRange({ from: start + 1, to: start + 19, step: 3 }),
        arrival - 1,
        arrival - 0.25,
      ];
      drawFrames({ plan, frames, source }).forEach((root, frame) => {
        const [{ ink, middle, diameter }] = getPackets(root);
        const at = `${name}: ${key} f${frame}`;
        const lines = getLines(root);
        const others = [
          ...getLabels({ root, theme }).flatMap(({ pill, words }) => {
            return [pill, words];
          }),
          ...getArrowheads(root),
          ...getCards(root).values(),
          ...lines
            .filter((_, index) => {
              return index !== line;
            })
            .map((other) => {
              return {
                left: Math.min(other.start.x, other.end.x),
                right: Math.max(other.start.x, other.end.x),
                top: other.start.y,
                bottom: other.start.y,
              };
            }),
        ];
        others.forEach((other) => {
          // A line drawn by hand strays up to 1.5 units from its place.
          const gap = getGap({ a: ink, b: other });
          assert.ok(gap >= -1.6, `${at}: ${gap} ${JSON.stringify(other)}`);
        });
        assert.ok(diameter >= 17.5, `${at}: ${diameter} px`);
        const strayed = Math.abs(middle.y - lines[line].start.y);
        assert.ok(strayed <= 2, `${at}: ${strayed} off its line`);
      });
    });
  });
});

test("under any curve a packet only goes forward and does not jump at the end", () => {
  GRAPH_THEME_ROWS.filter(({ name }) => {
    return /classic|travel/.test(name);
  }).forEach(({ name, source }) => {
    const frames = getFrameRange({ from: 143.25, to: 165.75, step: 0.25 });
    const places = Array.from(
      drawFrames({ plan, frames, source }).values(),
    ).map((root) => {
      return getPackets(root)[0].middle.x;
    });
    const steps = places.slice(1).map((x, index) => {
      return x - places[index];
    });
    steps.forEach((step, index) => {
      assert.ok(step > -1e-9, `${name}: f${frames[index + 1]} ${step}`);
    });
    const wholeSteps = getFrameRange({ from: 0, to: 20 }).map((index) => {
      return places[3 + (index + 1) * 4] - places[3 + index * 4];
    });
    const [before, last] = wholeSteps.slice(-2);
    assert.ok(last <= 1.5 * before + 0.5, `${name}: ${before}, then ${last}`);
  });
});

test("under any theme the mark for an arrival lies on its card, off the words and the arrowhead", () => {
  GRAPH_THEME_ROWS.forEach(({ name, source }) => {
    const padding = Number.parseFloat(getTheme(source).mantine.spacing.xs);
    const frames = TRIPS.map(({ arrival }) => {
      return arrival;
    });
    const drawn = drawFrames({ plan, frames, source });
    TRIPS.forEach(({ key, arrival, card }) => {
      const root = drawn.get(arrival)!;
      const { ink } = getArrivals(root).get(key)!;
      const box = getCards(root).get(card)!;
      const at = `${name}: ${key} ${JSON.stringify(ink)}`;
      assert.ok(ink.top >= box.top && ink.bottom <= box.bottom, at);
      assert.ok(ink.left >= box.left - 1.6, at);
      assert.ok(ink.right <= box.right + 1.6, at);
      const words = _getWordsRoom({ card: box, padding });
      assert.ok(getGap({ a: ink, b: words }) >= 0, at);
      getArrowheads(root).forEach((arrowhead) => {
        assert.ok(getGap({ a: ink, b: arrowhead }) >= -1.6, at);
      });
    });
  });
});

test("under any theme every card stands complete before the first packet", () => {
  GRAPH_THEME_ROWS.forEach(({ name, source }) => {
    const root = drawFrame({ plan, frame: 47, source });
    const words = Array.from(root.querySelectorAll("article, article *"));
    words.forEach((element) => {
      const opacity = getOpacity(element);
      assert.ok(opacity > 0.999, `${name}: ${element.textContent} ${opacity}`);
    });
    assert.deepEqual(Array.from(getCards(root).keys()), CARD_NAMES);
  });
});

test("the entrance runs at the theme's own pace where it has the time", () => {
  const plain = readPlan({
    path: "vocabulary/graph-packets",
    change: (raw) => {
      delete raw.shots[0].props.packetStyle;
      return raw;
    },
  });
  const frames = getFrameRange({ from: 8, to: 47 });
  const [ringed, dots] = [plan, plain].map((film) => {
    return Array.from(drawFrames({ plan: film, frames }).values()).map(
      (root) => {
        return Array.from(root.querySelectorAll("li")).map(getOpacity);
      },
    );
  });
  assert.deepEqual(ringed, dots);
  assert.ok(new Set(ringed[20]).size > 2, "the lines of a list follow on");
});

test("a theme without tempo or stagger draws no NaN", () => {
  const frames = [0, 30, 47, 60, 70, 90, 103, 150, 166, 209];
  drawFrames({ plan, frames, source: STOPPED_ROW.source }).forEach(
    (root, frame) => {
      // The heading belongs to every scene and is not read here.
      Array.from(root.querySelectorAll("svg, article")).forEach((part) => {
        assert.doesNotMatch(part.outerHTML, /NaN|Infinity/, `f${frame}`);
      });
    },
  );
});

test("the marks before the last arrival fade out and leave the ports dark", () => {
  [1, 0.8, 1.5].forEach((tempo) => {
    const source = makeSource({ semantic: { motion: { tempo } } });
    const frames = getFrameRange({ from: 48, to: 209 });
    const drawn = drawFrames({ plan, frames, source });
    TRIPS.slice(0, -1).forEach(({ key, arrival }) => {
      const opacities = frames
        .filter((frame) => {
          return frame >= arrival;
        })
        .map((frame) => {
          return getArrivals(drawn.get(frame)!).get(key)?.opacity ?? 0;
        });
      assert.equal(Math.min(...opacities.slice(0, 6)), 1, key);
      assert.equal(opacities.at(-1), 0, key);
      opacities.slice(1).forEach((opacity, index) => {
        assert.ok(opacity <= opacities[index], `${key}: lights up again`);
      });
    });
  });
});
