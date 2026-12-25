import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawObservation,
  getMarkedInk,
  OBSERVATION_INPUT_NAMES,
  OBSERVATION_INPUTS,
  observationStage,
  type Shot,
} from "./observationStage";

const { timingThemes } = observationStage;
const CONTACTS = [82, 100, 118];

/** The words of a frame that start with a digit, in alphabetical order. */
function _listFigures(shot: Shot): string {
  return getWordsFromMarkup(drawObservation(shot))
    .map(({ label }) => {
      return label;
    })
    .filter((label) => {
      return /^-?\d/u.test(label);
    })
    .sort()
    .join(", ");
}

/** The IDs of the rings on the map, in the order they are painted. */
function _listRings(shot: Shot): string[] {
  return [
    ...drawObservation(shot).matchAll(
      /<circle[^>]*data-point-check="([^"]*)"/g,
    ),
  ].map(([, id]) => {
    return id;
  });
}

function _getTip(shot: Shot): { x: number; y: number } {
  const [circle] = drawObservation(shot).match(
    /<circle[^>]*data-sampling-hand[^>]*>/,
  )!;
  const read = (name: string) => {
    return Number(circle.match(new RegExp(` ${name}="([^"]*)"`))![1]);
  };
  return { x: read("cx"), y: read("cy") };
}

test("readings, areas and the visit each come on their own cue", () => {
  const readings = ["27 deg C", "28 deg C", "29 deg C", "30 deg C"];
  const list = (...figures: string[]) => {
    return figures.sort().join(", ");
  };
  const steps = [
    { figures: "", frames: [0, 14, 20, 35.75] },
    { figures: list(...readings), frames: [36, 46, 55.75] },
    { figures: list(...readings, "2", "4"), frames: [56, 70, 81.75] },
    {
      figures: list(...readings, "2", "4", "1", "1", "28 deg C"),
      frames: [82, 100, 118, 150, 167],
    },
  ];
  timingThemes.forEach((themeName) => {
    steps.forEach(({ figures, frames }) => {
      frames.forEach((frame) => {
        const where = `${themeName} f${frame}`;
        assert.equal(_listFigures({ frame, themeName }), figures, where);
      });
    });
  });
});

test("ring, number, value and name of a visit come together at contact", () => {
  (["changed", "reversed"] as const).forEach((name) => {
    const input = OBSERVATION_INPUTS[name];
    timingThemes.forEach((themeName) => {
      CONTACTS.forEach((contact, visit) => {
        [contact - 0.25, contact].forEach((frame, step) => {
          const where = `${themeName} ${name} f${frame}`;
          const rings = _listRings({ frame, input, themeName });
          assert.equal(rings.length, visit + step, where);
          const markup = drawObservation({ frame, input, themeName });
          const labels = getWordsFromMarkup(markup).map((word) => {
            return word.label;
          });
          input.fieldChecks.forEach(({ id, label }, index) => {
            const isPlaced = rings.includes(id);
            const hasRow = markup.includes(`data-ordinal="${index}"`);
            assert.equal(hasRow, isPlaced, where);
            assert.equal(labels.includes(label), isPlaced, where);
          });
          rings.forEach((id) => {
            const index = input.fieldChecks.findIndex((check) => {
              return check.id === id;
            });
            const numNumbers = labels.filter((label) => {
              return label === String(index + 1);
            }).length;
            assert.ok(numNumbers >= 2, `${where} number and ordinal`);
          });
        });
      });
    });
  });
});

test("a value row belongs to its ring, whatever the order of the visits", () => {
  const input = OBSERVATION_INPUTS.reversed;
  assert.deepEqual(_listRings({ frame: 82, input }), ["visit-1"]);
  const words = getWordsFromMarkup(drawObservation({ frame: 82, input }));
  const labels = words.map(({ label }) => {
    return label;
  });
  assert.ok(labels.includes("Visit 1"));
  assert.ok(labels.includes("25 deg C"));
  assert.ok(!labels.includes("Visit 0"));
  const numbers = words.filter(({ label }) => {
    return label === "2";
  });
  assert.ok(numbers.length >= 2);
});

test("the tool is on the edge of its ring at contact, and not before", () => {
  (["default", "changed", "separated", "reversed"] as const).forEach((name) => {
    const input = OBSERVATION_INPUTS[name];
    timingThemes.forEach((themeName) => {
      input.fieldChecks.forEach((_check, visit) => {
        const contact = CONTACTS[visit];
        const markup = drawObservation({ frame: contact, input, themeName });
        const ring = getMarkedInk({ markup, name: "data-point-check" }).at(-1)!;
        const tip = _getTip({ frame: contact, input, themeName });
        const where = `${themeName} ${name} visit ${visit}`;
        assert.ok(Math.abs(tip.y - (ring.top + ring.bottom) / 2) < 0.01, where);
        assert.ok(Math.abs(tip.x - ring.left) < 1.5, where);
        const before = _getTip({ frame: contact - 1, input, themeName });
        assert.ok(Math.hypot(before.x - tip.x, before.y - tip.y) > 0.1, where);
      });
    });
  });
});

test("the sampler comes with f70, and never without a visit to make", () => {
  timingThemes.forEach((themeName) => {
    const count = (shot: Shot) => {
      const markup = drawObservation({ ...shot, themeName });
      return getMarkedInk({ markup, name: "data-team-position" }).length;
    };
    assert.equal(count({ frame: 69.75 }), 0, themeName);
    assert.ok(count({ frame: 70 }) > 0, themeName);
    const { minimum } = OBSERVATION_INPUTS;
    assert.equal(count({ frame: 90, input: minimum }), 0, themeName);
  });
});

test("the map opens at f16 and its cloud is gone by f55", () => {
  timingThemes.forEach((themeName) => {
    const count = ({ frame, name }: { frame: number; name: string }) => {
      const markup = drawObservation({ frame, themeName });
      return getMarkedInk({ markup, name }).length;
    };
    assert.equal(
      count({ frame: 15.75, name: "data-observation-cell" }),
      0,
      themeName,
    );
    assert.ok(
      count({ frame: 16, name: "data-observation-cell" }) > 0,
      themeName,
    );
    assert.ok(count({ frame: 35, name: "data-cloud-layer" }) > 0, themeName);
    assert.equal(count({ frame: 55, name: "data-cloud-layer" }), 0, themeName);
    assert.ok(count({ frame: 12, name: "data-globe-context" }) > 0, themeName);
  });
});

test("the cloud only gets fainter while it lifts", () => {
  timingThemes.forEach((themeName) => {
    const levels = getQuarterFrames({ from: 35, to: 55 }).map((frame) => {
      const markup = drawObservation({ frame, themeName });
      const [cloud] = getMarkedInk({ markup, name: "data-cloud-layer" });
      return cloud?.opacity ?? 0;
    });
    levels.slice(1).forEach((level, index) => {
      assert.ok(level <= levels[index] + 1e-9, themeName);
    });
    assert.ok(levels[8] < levels[0], themeName);
  });
});

test("a visit changes no cell, no reading and no area", () => {
  (["default", "changed", "measured"] as const).forEach((name) => {
    const input = OBSERVATION_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const read = (frame: number) => {
        const markup = drawObservation({ frame, input, themeName });
        const cells = markup.match(/<rect[^>]*data-cell-area[^>]*>/g);
        const [coverage] = markup.match(/<g[^>]*data-coverage[^>]*>/)!;
        return { cells, coverage };
      };
      const before = read(75);
      assert.equal(before.cells?.length, input.cells.length);
      CONTACTS.forEach((frame) => {
        assert.deepEqual(read(frame), before, `${themeName} ${name} f${frame}`);
      });
    });
  });
});

test("without totals no area is named, and the hatch keeps its key", () => {
  const input = { ...OBSERVATION_INPUTS.default, showCoverageTotals: false };
  const labels = getWordsFromMarkup(drawObservation({ frame: 150, input })).map(
    ({ label }) => {
      return label;
    },
  );
  const { copy } = input;
  assert.ok(labels.includes(copy.missing));
  assert.ok(!labels.includes(copy.observed));
  assert.ok(!labels.includes(copy.areaUnit));
  assert.ok(!labels.includes("4"));
});

test("the picture is settled from f120 to the loop fade", () => {
  OBSERVATION_INPUT_NAMES.forEach((name) => {
    const input = OBSERVATION_INPUTS[name];
    if (["dense", "separated"].includes(name)) {
      return;
    }
    timingThemes.forEach((themeName) => {
      const settled = drawObservation({ frame: 120, input, themeName });
      [139.5, 150, 167].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        const later = drawObservation({ frame, input, themeName });
        assert.equal(later, settled, where);
      });
    });
  });
});

test("the sampler walks at a pace that can be followed", () => {
  // The most units in one frame, more where a way is longer.
  const paces = {
    default: 60,
    changed: 60,
    measured: 110,
    separated: 110,
    reversed: 110,
  };
  Object.entries(paces).forEach(([name, fastest]) => {
    const input = OBSERVATION_INPUTS[name as keyof typeof paces];
    const places = Array.from({ length: 51 }, (_, step) => {
      const [, x, y] = drawObservation({ frame: 70 + step, input }).match(
        /data-team-position[^>]*data-x="([^"]*)" data-y="([^"]*)"/,
      )!;
      return { x: Number(x), y: Number(y) };
    });
    places.slice(1).forEach(({ x, y }, index) => {
      const before = places[index];
      const way = Math.hypot(x - before.x, y - before.y);
      const where = `${name} f${71 + index} ${way}`;
      assert.ok(way <= fastest, where);
    });
    assert.ok(places[1].x > places[0].x, `${name} sets out at once`);
  });
});

test("the sampler stays in its row between two places of one cell", () => {
  const input = OBSERVATION_INPUTS.changed;
  const xs = getQuarterFrames({ from: 82, to: 118 }).map((frame) => {
    const [, x] = drawObservation({ frame, input }).match(
      /data-team-position[^>]*data-x="([^"]*)"/,
    )!;
    return Number(x);
  });
  xs.slice(1).forEach((x, index) => {
    assert.ok(x <= xs[index] + 1e-9, "from right to left");
  });
  assert.ok(Math.min(...xs) > 480, "never back beside the map");
});
