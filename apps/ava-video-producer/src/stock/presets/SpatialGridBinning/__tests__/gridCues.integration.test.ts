import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { isInside } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getResultBox,
  getTokensFromMarkup,
  GRID_INPUTS,
  gridStage,
} from "./gridStage";
import type { Input } from "../SpatialGridBinning.schema";

const { draw, getTheme, timingThemes } = gridStage;

type Shot = { frame: number; input?: Input; themeName?: string };

function _draw({
  input = GRID_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

function _readAll({
  name,
  ...shot
}: Readonly<Shot & Readonly<{ name: string }>>): string[] {
  return [..._draw(shot).matchAll(new RegExp(` ${name}="([^"]*)"`, "g"))].map(
    ([, value]) => {
      return value;
    },
  );
}

/** The large figure at the top right of each box, or "" where none stands. */
function _getCounts(shot: Readonly<Shot>): string[] {
  const { input = GRID_INPUTS.default } = shot;
  const words = getWordsFromMarkup(_draw(shot));
  return Array.from({ length: input.grid.columns ** 2 }, (_, index) => {
    const { left, top, right } = getResultBox({ index, input });
    const corner = { left: right - 64, top, right, bottom: top + 33 };
    assert.ok(corner.left > left);
    const inCorner = words.filter((word) => {
      return isInside(word, corner) && /^\d+$/.test(word.label);
    });
    assert.ok(inCorner.length < 2);
    return inCorner[0]?.label ?? "";
  });
}

/** The number between "Assigned" and "/ supplied", or "" without one. */
function _getAssigned(shot: Readonly<Shot>): string {
  const words = getWordsFromMarkup(_draw(shot));
  const from = words.find(({ label }) => {
    return label === "Assigned";
  });
  const to = words.find(({ label }) => {
    return label.startsWith("/ supplied ");
  });
  assert.ok(from && to, "the sum is named");
  const inside = words.filter(({ left, right, top, label }) => {
    return (
      left > from.right &&
      right < to.left &&
      Math.abs(top - from.top) < 6 &&
      /^\d+$/.test(label)
    );
  });
  return inside[0]?.label ?? "";
}

/** How far each result box is from the ground, on one color channel each. */
function _getShades(shot: Readonly<Shot>): number[] {
  const { themeName = "classic" } = shot;
  const ground = toRgba(getTheme(themeName).semantic.color.ground);
  return [
    ..._draw(shot).matchAll(/data-cell-shade="\d+"[^>]* fill="([^"]*)"/g),
  ].map(([, fill]) => {
    const color = toRgba(fill);
    return (["r", "g", "b"] as const).reduce((sum, channel) => {
      return sum + Math.abs(color[channel] - ground[channel]);
    }, 0);
  });
}

test("plot, axes, points and waiting boxes come in at f12 and stand", () => {
  timingThemes.forEach((themeName) => {
    const before = _draw({ frame: 11.75, themeName });
    ["data-count-token", "data-cell-shade", "data-waiting"].forEach((name) => {
      assert.ok(!before.includes(name), `${themeName} ${name}`);
    });
    const early = _getTexts({ frame: 11.75, themeName });
    ["X", "Y", "a", "Assigned"].forEach((text) => {
      assert.ok(!early.includes(text), `${themeName} ${text}`);
    });
    assert.match(_draw({ frame: 12, themeName }), /data-waiting="0"/);
    assert.equal(
      _draw({ frame: 47, themeName }),
      _draw({ frame: 47.75, themeName }),
      themeName,
    );
    const texts = _getTexts({ frame: 47, themeName });
    ["X", "Y", "a", "b", "c", "d", "Assigned", "/ supplied 4"].forEach(
      (text) => {
        assert.ok(texts.includes(text), `${themeName} ${text}`);
      },
    );
    ["X1 · Y1", "X2 · Y1", "X1 · Y2", "X2 · Y2"].forEach((text) => {
      assert.ok(texts.includes(text), `${themeName} ${text}`);
    });
  });
});

test("no box has a count, a zero or a shade before the first landing", () => {
  timingThemes.forEach((themeName) => {
    [14, 30, 47, 48, 60, 75.5, 76, 76.75].forEach((frame) => {
      const shot = { frame, themeName };
      const where = `${themeName} f${frame}`;
      assert.deepEqual(_getCounts(shot), ["", "", "", ""], where);
      assert.equal(_getAssigned(shot), "", where);
      assert.deepEqual(_getShades(shot), [0, 0, 0, 0], where);
      assert.deepEqual(
        _readAll({ ...shot, name: "data-cell-count" }),
        [],
        where,
      );
      assert.deepEqual(
        _readAll({ ...shot, name: "data-waiting" }),
        ["0", "1", "2", "3", "sum"],
        where,
      );
    });
  });
});

test("a landing changes token, count, shade and sum on one frame", () => {
  const steps = [
    { frame: 77, counts: ["1", "", "", ""], sum: "1", waiting: "123" },
    { frame: 81, counts: ["2", "", "", ""], sum: "2", waiting: "123" },
    { frame: 85, counts: ["2", "1", "", ""], sum: "3", waiting: "23" },
    { frame: 89, counts: ["2", "1", "0", "1"], sum: "4", waiting: "" },
  ];
  timingThemes.forEach((themeName) => {
    steps.forEach(({ frame, counts, sum, waiting }, index) => {
      const nextLanding = steps[index + 1]?.frame ?? 166;
      [frame, frame + 0.25, nextLanding - 0.25].forEach((at) => {
        const shot = { frame: at, themeName };
        const where = `${themeName} f${at}`;
        assert.deepEqual(_getCounts(shot), counts, where);
        assert.equal(_getAssigned(shot), sum, where);
        assert.deepEqual(
          _readAll({ ...shot, name: "data-waiting" }).join(""),
          waiting,
          where,
        );
        const unit = _getShades(shot).map((shade, cell) => {
          const count = Number(counts[cell]);
          assert.equal(shade > 0, count > 0, `${where} box ${cell}`);
          return count > 0 ? shade / count : undefined;
        });
        const units = unit.filter((share) => {
          return share !== undefined;
        });
        // One record is worth one step of shade, in any box.
        assert.ok(Math.max(...units) - Math.min(...units) <= 2, where);
      });
    });
  });
});

test("the point's own box in the plot answers when it leaves", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      const name = "data-source-cell";
      return _readAll({ frame, themeName, name }).map(Number);
    };
    assert.deepEqual(read(47.75), [], themeName);
    assert.ok(read(48).includes(0), themeName);
    assert.deepEqual(read(76), [0, 1, 3], themeName);
    assert.deepEqual(read(81), [1, 3], themeName);
    assert.deepEqual(read(88.75), [3], themeName);
    assert.deepEqual(read(89), [], themeName);
  });
});

test("the picture holds from the last landing to the fade", () => {
  timingThemes.forEach((themeName) => {
    const settled = _draw({ frame: 89, themeName });
    [90.5, 110, 132, 150, 165].forEach((frame) => {
      assert.equal(
        _draw({ frame, themeName }),
        settled,
        `${themeName} ${frame}`,
      );
    });
  });
});

test("inner lines belong to the higher box and 100 to the last", () => {
  const getSettled = (name: keyof typeof GRID_INPUTS): string[] => {
    return _getCounts({ frame: 150, input: GRID_INPUTS[name] });
  };
  assert.deepEqual(getSettled("changed"), ["1", "0", "0", "2"]);
  assert.deepEqual(getSettled("minimum"), ["0", "0", "0", "1"]);
  assert.deepEqual(getSettled("thirds"), "110111001".split(""));
  const exact = {
    ...GRID_INPUTS.default,
    grid: { columns: 3, rows: 3 },
    points: [
      { id: "a", x: 100 / 3, y: 0 },
      { id: "b", x: 200 / 3, y: 200 / 3 },
      { id: "c", x: 100, y: 100 },
    ],
  };
  assert.deepEqual(
    _getCounts({ frame: 150, input: exact }),
    "010000002".split(""),
  );
  const changed = _draw({ frame: 60, input: GRID_INPUTS.changed });
  assert.doesNotMatch(changed, /data-source-ghost/);
  assert.match(_draw({ frame: 60 }), /data-source-ghost="a"/);
});

test("a ghost stands only where a point has left", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number): string[] => {
      return _readAll({ frame, themeName, name: "data-source-ghost" });
    };
    [12, 20, 47, 47.75].forEach((frame) => {
      assert.deepEqual(read(frame), [], `${themeName} f${frame}`);
    });
    assert.ok(read(48).includes("a"), themeName);
    assert.deepEqual(read(76), ["a", "b", "c", "d"], themeName);
    assert.deepEqual(read(150), ["a", "b", "c", "d"], themeName);
  });
});

test("a full box shows one token and lists every key once", () => {
  const input = GRID_INPUTS.dense;
  const box = getResultBox({ index: 0, input });
  const getKeys = (frame: number): string[] => {
    const markup = _draw({ frame, input });
    const landed = getTokensFromMarkup(markup).filter(({ id }) => {
      return frame >= 77 + 4 * Number(id);
    });
    assert.equal(landed.length, frame < 77 ? 0 : 1, `f${frame}`);
    return getWordsFromMarkup(markup)
      .filter((word) => {
        return (
          isInside(word, box) &&
          word.top > box.top + 33 &&
          word.left > box.left + 32 &&
          /^\d+$/.test(word.label)
        );
      })
      .map(({ label }) => {
        return label;
      });
  };
  assert.deepEqual(getKeys(76), []);
  assert.deepEqual(getKeys(77), ["1"]);
  assert.deepEqual(getKeys(89.75), ["1", "2", "3", "4"]);
  const all = Array.from({ length: 12 }, (_, index) => {
    return String(index + 1);
  });
  assert.deepEqual(getKeys(121), all);
  assert.deepEqual(_getCounts({ frame: 120.75, input }).slice(0, 2), [
    "11",
    "",
  ]);
  assert.deepEqual(_getCounts({ frame: 121, input }), ["12", ..."00000000"]);
  assert.equal(_getAssigned({ frame: 121, input }), "12");
  const tokens = getTokensFromMarkup(_draw({ frame: 121, input }));
  assert.deepEqual(
    tokens.map(({ id }) => {
      return id;
    }),
    ["11"],
  );
});
