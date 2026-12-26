import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { CLUSTER_INPUTS, clusterStage } from "./clusterStage";
import type { Input } from "../MapClusterUnfold.schema";

const { draw, timingThemes } = clusterStage;

type Shot = { frame: number; input?: Input; themeName?: string };

function _draw({
  input = CLUSTER_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

/** What the map says it shows. */
function _getHeading(shot: Readonly<Shot>): string[] {
  const { labels } = shot.input ?? CLUSTER_INPUTS.default;
  const headings = [labels.points, labels.clusters, "Unfolding"];
  return _getTexts(shot).filter((text) => {
    return headings.includes(text);
  });
}

/** The counts on the map, and the painted counts under the names. */
function _getCounts(shot: Readonly<Shot>): { map: string[]; list: string[] } {
  const markup = _draw(shot);
  const map = [...markup.matchAll(/data-location-count="(\d+)"/g)];
  const inList = getWordsFromMarkup(markup).filter(({ label, top }) => {
    return top > 562 && /^\d$/.test(label);
  });
  // A single number after a count names the point that is counted.
  const rings = inList.filter(({ left }) => {
    return (left - 48) % 162 < 28;
  });
  return {
    map: map.map(([, count]) => {
      return count;
    }),
    list: rings.map(({ label }) => {
      return label;
    }),
  };
}

function _getPoints(
  shot: Readonly<Shot>,
): Array<{ id: string; x: number; y: number }> {
  return [..._draw(shot).matchAll(/<circle [^>]*data-point="[^>]*>/g)].map(
    ([tag]) => {
      const read = (name: string): string => {
        return tag.match(new RegExp(` ${name}="([^"]*)"`))![1];
      };
      return {
        id: read("data-point"),
        x: Number(read("cx")),
        y: Number(read("cy")),
      };
    },
  );
}

/** Themes that draw plain circles, whose middle can be read. */
const smoothThemes = timingThemes.filter((themeName) => {
  return clusterStage.getTheme(themeName).semantic.sketch.shape.roughness === 0;
});

test("points, list and total come in at f12 and stand by f44", () => {
  timingThemes.forEach((themeName) => {
    const before = { frame: 11.75, themeName };
    assert.deepEqual(_getPoints(before), [], themeName);
    assert.ok(!_getTexts(before).includes("1 · Point A → 1"), themeName);
    assert.ok(!_getTexts(before).includes("Same supplied points: 4"));
    assert.ok(_getTexts({ frame: 12, themeName }).includes("1 · Point A → 1"));
    const stand = _draw({ frame: 44, themeName });
    assert.equal(stand, _draw({ frame: 44.75, themeName }), themeName);
    const texts = _getTexts({ frame: 44, themeName });
    [
      "1",
      "2",
      "3",
      "4",
      "4 · Point D → 2",
      "Same supplied points: 4",
      "Individual records",
    ].forEach((text) => {
      assert.ok(texts.includes(text), `${themeName} ${text}`);
    });
  });
});

test("the heading and all counts change on one frame, each time", () => {
  const nothing = { map: [], list: [] };
  const together = { map: ["2", "2"], list: ["2", "2"] };
  timingThemes.forEach((themeName) => {
    (
      [
        [[44, 45, 60.25, 77, 77.75], "Individual records", nothing],
        [[78, 90.5, 103, 103.75], "Grouped display", together],
        [[104, 104.25, 120, 136, 136.75], "Unfolding", nothing],
        [[137, 150, 165], "Individual records", nothing],
      ] as const
    ).forEach(([frames, heading, counts]) => {
      frames.forEach((frame) => {
        const where = `${themeName} f${frame}`;
        assert.deepEqual(_getHeading({ frame, themeName }), [heading], where);
        assert.deepEqual(_getCounts({ frame, themeName }), counts, where);
        const total = _getTexts({ frame, themeName }).filter((text) => {
          return text === "Same supplied points: 4";
        });
        assert.equal(total.length, 1, where);
      });
    });
  });
});

test("at f137 the picture is the one of f44, and it stays", () => {
  timingThemes.forEach((themeName) => {
    const start = _draw({ frame: 44, themeName });
    [137, 141.25, 150, 165].forEach((frame) => {
      assert.equal(
        _draw({ frame, themeName }),
        start,
        `${themeName} f${frame}`,
      );
    });
  });
});

test("points go straight to their group and back without a jump", () => {
  const start = _getPoints({ frame: 44 });
  const middle = _getPoints({ frame: 90 });
  smoothThemes.forEach((themeName) => {
    (
      [
        [45, 78],
        [104, 137],
      ] as const
    ).forEach(([from, to]) => {
      const isJoining = from === 45;
      const [first, last] = isJoining ? [start, middle] : [middle, start];
      let steps: number[] = [];
      let previous = 0;
      getQuarterFrames({ from: from - 1, to }).forEach((frame) => {
        const points = _getPoints({ frame, themeName });
        const where = `${themeName} f${frame}`;
        const shares = points.map(({ x, y }, index) => {
          const [a, b] = [first[index], last[index]];
          const length = Math.hypot(b.x - a.x, b.y - a.y);
          const gone = Math.hypot(x - a.x, y - a.y);
          const left = Math.hypot(b.x - x, b.y - y);
          assert.ok(Math.abs(gone + left - length) < 1e-6, where);
          return gone / length;
        });
        assert.ok(shares[0] >= previous - 1e-9, where);
        steps = [...steps, shares[0] - previous];
        [previous] = shares;
      });
      assert.equal(previous, 1, themeName);
      // No curve crosses more than a fifth of the way in a quarter frame, and
      // none leaps at the end.
      assert.ok(Math.max(...steps) < 0.2, `${themeName} ${Math.max(...steps)}`);
      const [before, atEnd] = steps.slice(-2);
      assert.ok(atEnd <= 1.5 * before + 0.01, `${themeName} ${atEnd}`);
      const at = (frame: number): number => {
        const { x, y } = _getPoints({ frame, themeName })[0];
        return Math.hypot(x - first[0].x, y - first[0].y);
      };
      assert.equal(at(from - 0.25), 0, themeName);
      assert.ok(at(from) > 0, themeName);
      assert.ok(at(to - 0.25) < at(to), themeName);
    });
  });
});

test("small rings keep the true places, and only while points are away", () => {
  timingThemes.forEach((themeName) => {
    [44, 44.75, 137].forEach((frame) => {
      assert.doesNotMatch(_draw({ frame, themeName }), /data-origin/);
    });
    [45, 78, 104, 136.75].forEach((frame) => {
      const rings = [
        ..._draw({ frame, themeName }).matchAll(
          /data-origin="([^"]*)"><circle cx="([^"]*)" cy="([^"]*)"/g,
        ),
      ].map(([, id, x, y]) => {
        return { id, x: Number(x), y: Number(y) };
      });
      assert.deepEqual(
        rings,
        CLUSTER_INPUTS.default.points.map(({ id, x, y }) => {
          return { id, x: 48 + (x * 480) / 100, y: 140 + (y * 360) / 100 };
        }),
      );
    });
  });
});

test("groups with one middle share one ring that names both", () => {
  const shot = { input: CLUSTER_INPUTS.sharedCenter, frame: 90 };
  assert.deepEqual(_getCounts(shot), { map: ["4"], list: ["2", "2"] });
  const words = getWordsFromMarkup(_draw(shot));
  const getPlaces = (text: string): string[] => {
    return words
      .filter(({ label }) => {
        return label === text;
      })
      .map(({ top }) => {
        return top > 500 ? "list" : "map";
      });
  };
  assert.deepEqual(getPlaces("1, 2 + 3, 4"), ["map"]);
  assert.deepEqual(getPlaces("1, 2"), ["list"]);
  assert.deepEqual(getPlaces("3, 4"), ["list"]);
});

test("a single point keeps its 1, and changed groups count 1 and 3", () => {
  const { changed, single, minimum } = CLUSTER_INPUTS;
  const one = { frame: 90, input: changed };
  assert.deepEqual(_getCounts(one), { map: ["1", "3"], list: ["1", "3"] });
  assert.deepEqual(_getCounts({ frame: 90, input: single }).map, ["3", "1"]);
  assert.deepEqual(_getCounts({ frame: 90, input: minimum }).map, ["3"]);
  const ids = _getTexts(one).filter((text) => {
    return /^[a-d]$/.test(text);
  });
  assert.deepEqual(ids, []);
  // B still starts from its own place in the west.
  const [, b] = _getPoints({ frame: 44, input: changed });
  assert.deepEqual(b, { id: "b", x: 48 + 28 * 4.8, y: 140 + 45 * 3.6 });
});

test("points that share place and group move under one count", () => {
  const input = CLUSTER_INPUTS.sharedPlace;
  assert.deepEqual(_getCounts({ frame: 44, input }).map, ["3"]);
  assert.ok(_getTexts({ frame: 44, input }).includes("1–3"));
  // Right after they part from C there is no room for a ring.
  [56, 60, 70, 120].forEach((frame) => {
    assert.deepEqual(_getCounts({ frame, input }).map, ["2"], `f${frame}`);
  });
  assert.deepEqual(_getCounts({ frame: 90, input }).map, ["2", "2"]);
  assert.deepEqual(_getCounts({ frame: 137, input }).map, ["3"]);
});

test("an ID stands on the baseline of its entry", () => {
  const words = getWordsFromMarkup(_draw({ frame: 44 }));
  const getBaseline = (text: string): number => {
    const markup = _draw({ frame: 44 });
    const [, y] = markup.match(
      new RegExp(`<text[^>]* y="([\\d.]+)"[^>]*>(?:<tspan[^>]*>)?${text}<`),
    )!;
    return Number(y);
  };
  assert.ok(words.length > 0);
  ["a", "b", "c", "d"].forEach((id, index) => {
    const entry = words.find(({ label }) => {
      return label.startsWith(`${index + 1} · `) && label.includes("Point");
    })!;
    const key = words.find(({ label }) => {
      return label === id;
    })!;
    assert.ok(key.left > entry.right, id);
    assert.equal(getBaseline(id), 153 + index * 44, id);
  });
});
