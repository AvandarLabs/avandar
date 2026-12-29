import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getPaintedInkFromMarkup,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  DRILL_INPUT_NAMES,
  DRILL_INPUTS,
  drillStage,
  getCards,
  getMembers,
  getPlaces,
} from "./drillStage";
import { getTextsFromMarkup, type Word } from "./getTextsFromMarkup";
import type { Input } from "../NestedDrilldownWindow.schema";

const { draw, timingThemes } = drillStage;
/** From here on a text or a mark counts as readable. */
const READABLE = 0.9;
const TWO_LEVEL_NAMES = DRILL_INPUT_NAMES.filter((name) => {
  return DRILL_INPUTS[name].selectionPath.length === 2;
});
const ONE_LEVEL_NAMES = DRILL_INPUT_NAMES.filter((name) => {
  return DRILL_INPUTS[name].selectionPath.length === 1;
});

type Shot = { frame: number; input: Input; themeName?: string };

function _getTexts(shot: Readonly<Shot>): Word[] {
  return getTextsFromMarkup(draw(shot));
}

/** The levels of the path that are painted under its root, in order. */
function _getPath(shot: Readonly<Shot>): string[] {
  return _getTexts(shot)
    .filter(({ data }) => {
      return data["data-breadcrumb-level"] !== undefined;
    })
    .map(({ label, opacity }) => {
      assert.ok(opacity >= READABLE, `${shot.themeName} ${label} ${opacity}`);
      return label;
    });
}

/** Every input in Classic and two of them under every way to time them. */
const SHOTS: Array<Omit<Readonly<Shot>, "frame"> & { where: string }> = [
  ...DRILL_INPUT_NAMES.map((name) => {
    return { input: DRILL_INPUTS[name], themeName: "classic", where: name };
  }),
  ...(["default", "changed"] as const).flatMap((name) => {
    return timingThemes.slice(1).map((themeName) => {
      const where = `${name} ${themeName}`;
      return { input: DRILL_INPUTS[name], themeName, where };
    });
  }),
];

test("the path shows only its root up to f65, one level on f66, two on f124", () => {
  SHOTS.forEach(({ where, ...shot }) => {
    const [parent, ...child] = shot.input.selectionPath;
    const paths = [14, 38, 65.75, 66, 90, 123.75, 124, 165].map((frame) => {
      return _getPath({ ...shot, frame });
    });
    const [one, all] = [[parent], [parent, ...child]];
    assert.deepEqual(paths, [[], [], [], one, one, one, all, all], where);
    const root = _getTexts({ ...shot, frame: 38 }).find(({ label }) => {
      return label === shot.input.labels.root;
    });
    assert.ok(root && root.opacity >= READABLE, where);
  });
});

test("each step holds exactly the records of its part of the path", () => {
  SHOTS.forEach(({ where, ...shot }) => {
    [
      { frames: [14, 38], numLevels: 0 },
      { frames: [66, 78, 90, 90.75], numLevels: 1 },
      { frames: [124, 125, 150, 165], numLevels: 2 },
    ].forEach(({ frames, numLevels }) => {
      frames.forEach((frame) => {
        const cards = getCards(draw({ ...shot, frame }));
        assert.deepEqual(
          [...cards.keys()].sort(),
          getMembers({ input: shot.input, numLevels }).sort(),
          `${where} f${frame}`,
        );
        [...cards].forEach(([id, { opacity }]) => {
          assert.ok(
            frame < 36 || opacity >= READABLE,
            `${where} f${frame} ${id} ${opacity}`,
          );
        });
      });
    });
  });
});

/** The two times on which records leave, and from when others may move. */
const LEVELS = [
  { numLevels: 1, leave: 39, commit: 66 },
  { numLevels: 2, leave: 91, commit: 124 },
];

LEVELS.forEach(({ numLevels, leave, commit }) => {
  test(`on level ${numLevels} records leave in place before the others move`, () => {
    SHOTS.forEach(({ where, ...shot }) => {
      const staying = getMembers({ input: shot.input, numLevels });
      const start = getCards(draw({ ...shot, frame: leave - 0.25 }));
      const hasLeavers = [...start.keys()].some((id) => {
        return !staying.includes(id);
      });
      getQuarterFrames({ from: leave - 0.25, to: commit - 0.25 }).forEach(
        (frame) => {
          const cards = getCards(draw({ ...shot, frame }));
          const leavers = [...cards].filter(([id]) => {
            return !staying.includes(id);
          });
          leavers.forEach(([id, { opacity: _opacity, ...box }]) => {
            const { opacity: _first, ...first } = start.get(id)!;
            assert.deepEqual(box, first, `${where} f${frame} ${id} left`);
          });
          if (leavers.length > 0) {
            staying.forEach((id) => {
              const place = cards.get(id)!;
              const first = start.get(id)!;
              assert.ok(place.opacity >= READABLE, `${where} f${frame} ${id}`);
              assert.deepEqual(
                [place.left, place.top, place.right, place.bottom],
                [first.left, first.top, first.right, first.bottom],
                `${where} f${frame} ${id} moved too early`,
              );
            });
          }
        },
      );
      if (hasLeavers) {
        const faint = getCards(draw({ ...shot, frame: leave + 1 }));
        assert.ok(
          [...faint].some(([id, { opacity }]) => {
            return !staying.includes(id) && opacity > 0.05 && opacity < 1;
          }),
          `${where} nothing fades after f${leave}`,
        );
      }
    });
  });
});

/** The values that stand in the cards of a frame, by record. */
function _getValues({
  records,
  ...shot
}: Readonly<Shot & Readonly<{ records: Input["records"] }>>): Map<
  string,
  Word[]
> {
  const texts = _getTexts(shot);
  return new Map(
    records.map(({ id, label }) => {
      return [
        id,
        texts.filter((text) => {
          return text.data["data-record-card"] === id && text.label !== label;
        }),
      ];
    }),
  );
}

test("on f124 every card that is left tells its value under its name", () => {
  SHOTS.filter(({ input }) => {
    return input.selectionPath.length === 2;
  }).forEach(({ where, ...shot }) => {
    const { input } = shot;
    const members = getMembers({ input, numLevels: 2 });
    const records = input.records.filter(({ id }) => {
      return members.includes(id);
    });
    [38, 66, 90, 123.75].forEach((frame) => {
      const values = [..._getValues({ ...shot, frame, records }).values()];
      assert.deepEqual(values.flat(), [], `${where} f${frame}`);
    });
    [124, 125, 165].forEach((frame) => {
      const markup = draw({ ...shot, frame });
      const cards = getCards(markup);
      const names = getTextsFromMarkup(markup).filter(({ data, label }) => {
        return (
          data["data-record-card"] !== undefined &&
          label !== input.selectionPath[1]
        );
      });
      _getValues({ ...shot, frame, records }).forEach((values, id) => {
        const at = `${where} f${frame} ${id}`;
        assert.deepEqual(
          values.map(({ label }) => {
            return label;
          }),
          [input.selectionPath[1]],
          at,
        );
        const [value] = values;
        const name = names.find(({ data }) => {
          return data["data-record-card"] === id;
        })!;
        assert.ok(value.opacity >= READABLE, at);
        assert.ok(value.top >= name.bottom, `${at} not under its name`);
        assert.ok(isInside(value, cards.get(id)!), `${at} not in its card`);
      });
    });
  });
});

test("a path of one level is finished on f66 and tells no second dimension", () => {
  ONE_LEVEL_NAMES.forEach((name) => {
    const input = DRILL_INPUTS[name];
    const settled = draw({ frame: 66, input });
    assert.doesNotMatch(settled, /data-second-selection|data-subgroup/);
    getQuarterFrames({ from: 39, to: 165 }).forEach((frame) => {
      const labels = _getTexts({ frame, input })
        .filter(({ data }) => {
          return data["data-parent-group"] === undefined;
        })
        .map(({ label }) => {
          return label;
        });
      const members = input.records.map(({ groups }) => {
        return groups[1];
      });
      assert.ok(!labels.includes(input.dimensions[1]), `${name} f${frame}`);
      if (name !== "minimum") {
        assert.ok(
          members.every((value) => {
            return !labels.includes(value);
          }),
          `${name} f${frame}`,
        );
      }
      if (frame >= 66) {
        assert.equal(draw({ frame, input }), settled, `${name} f${frame}`);
      }
    });
  });
});

/** The strongest opacity of each text of a frame that is on a list. */
function _getOpacities({
  labels,
  ...shot
}: Readonly<Shot & Readonly<{ labels: readonly string[] }>>): number[] {
  const texts = _getTexts(shot);
  return labels.map((label) => {
    return Math.max(
      0,
      ...texts.filter(propEq("label", label)).map(({ opacity }) => {
        return opacity;
      }),
    );
  });
}

test("the heads of a step can be read on its first frame, and not too early", () => {
  SHOTS.filter(({ where }) => {
    return where.startsWith("default");
  }).forEach(({ where, ...shot }) => {
    const { labels, dimensions } = shot.input;
    const opening = [labels.detail, labels.context, dimensions[1], "Review"];
    const getOpacities = (frame: number): number[] => {
      return _getOpacities({ ...shot, frame, labels: opening });
    };
    assert.deepEqual(getOpacities(38.75), [0, 0, 0, 0], where);
    getOpacities(66).forEach((opacity, index) => {
      assert.ok(opacity >= READABLE, `${where} ${opening[index]} ${opacity}`);
    });
    const [area] = _getOpacities({
      ...shot,
      frame: 38,
      labels: [dimensions[0]],
    });
    assert.ok(area >= READABLE, `${where} ${dimensions[0]}`);
    // What stays to the end, and the head that has handed its value on.
    const [detail, context, state, review] = getOpacities(124);
    assert.deepEqual([detail, context, state, review], [1, 1, 1, 0], where);
    assert.deepEqual(
      _getTexts({ ...shot, frame: 124 }).filter(({ data }) => {
        return data["data-subgroup"] !== undefined;
      }),
      [],
      where,
    );
  });
});

test("the heads of a step still fade in, they do not jump", () => {
  const { labels, dimensions } = DRILL_INPUTS.default;
  [labels.detail, labels.context, dimensions[1], "Review"].forEach((label) => {
    const opacities = getQuarterFrames({ from: 39, to: 66 }).map((frame) => {
      return _getOpacities({
        frame,
        input: DRILL_INPUTS.default,
        labels: [label],
      })[0];
    });
    const faint = opacities.filter((opacity) => {
      return opacity > 0 && opacity < READABLE;
    });
    assert.ok(faint.length >= 8, `${label} ${faint.length}`);
    opacities.forEach((opacity, index) => {
      assert.ok(opacity >= (opacities[index - 1] ?? 0), `${label} ${index}`);
    });
  });
});

test("without context no parent group is left on f66", () => {
  timingThemes.forEach((themeName) => {
    [DRILL_INPUTS.changed, DRILL_INPUTS.lastColumn].forEach((input) => {
      [66, 90, 124, 165].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.doesNotMatch(markup, /data-parent-group/, where);
        const words = [input.dimensions[0], input.labels.context];
        assert.deepEqual(
          _getOpacities({ frame, input, themeName, labels: words }),
          [0, 0],
          where,
        );
      });
    });
  });
});

test("a window opens around the group on f39, and inside it around the subgroup on f79", () => {
  SHOTS.forEach(({ where, ...shot }) => {
    const hasChild = shot.input.selectionPath.length === 2;
    const getWindows = (frame: number): boolean[] => {
      const markup = draw({ ...shot, frame });
      return ["data-first-selection", "data-second-selection"].map(
        (attribute) => {
          return getPlaces({ markup, attribute }).size === 1;
        },
      );
    };
    assert.deepEqual(getWindows(38.75), [false, false], where);
    assert.deepEqual(getWindows(39), [true, false], where);
    assert.deepEqual(getWindows(78.75), [true, false], where);
    assert.deepEqual(getWindows(79), [true, hasChild], where);
    assert.deepEqual(getWindows(165), [true, hasChild], where);
  });
});

test("nothing is seen before f12 and everything can be read by f36", () => {
  SHOTS.forEach(({ where, ...shot }) => {
    [0, 11.75].forEach((frame) => {
      const markup = draw({ ...shot, frame });
      assert.deepEqual(getTextsFromMarkup(markup), [], `${where} f${frame}`);
      assert.deepEqual(getPaintedInkFromMarkup(markup), [], where);
      // The overview is already there for whoever reads the drawing.
      const marks = markup.match(/<(?:path|rect|text)\b/gu) ?? [];
      assert.ok(marks.length > shot.input.records.length, `${where} f${frame}`);
    });
    assert.ok(getCards(draw({ ...shot, frame: 12 })).size > 0, where);
    [36, 38.75].forEach((frame) => {
      _getTexts({ ...shot, frame }).forEach(({ label, opacity }) => {
        assert.ok(opacity >= READABLE, `${where} f${frame} ${label}`);
      });
    });
  });
});

test("each step stands still until the next one, and the last to the fade", () => {
  SHOTS.forEach(({ where, ...shot }) => {
    const [opened, chosen] = [66, 124].map((frame) => {
      return draw({ ...shot, frame });
    });
    [70, 78.75].forEach((frame) => {
      assert.equal(draw({ ...shot, frame }), opened, `${where} f${frame}`);
    });
    [125, 138.25, 150, 167].forEach((frame) => {
      assert.equal(draw({ ...shot, frame }), chosen, `${where} f${frame}`);
    });
  });
});
