import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import {
  FEW_THEMES,
  getContacts,
  getIds,
  getInks,
  getMarkBoxes,
  getMarkInks,
  getPointNames,
  getTaggedTexts,
  GRID_BOXES,
  makeInputFromPlaces,
  REGISTRATION_INPUT_NAMES,
  REGISTRATION_INPUTS,
  registrationStage,
} from "./registrationStage";

const { draw, makeElement, timingThemes } = registrationStage;

/** The middles of the marks in a grid, each one once. */
function _getMiddles(
  options: Readonly<{ markup: string; grid: keyof typeof GRID_BOXES }>,
): string[] {
  return getMarkBoxes(options).map(({ left, right, top, bottom }) => {
    return `${((left + right) / 2).toFixed(2)},${((top + bottom) / 2).toFixed(2)}`;
  });
}

test("no mark is in the second grid before the first contact", () => {
  timingThemes.forEach((themeName) => {
    REGISTRATION_INPUT_NAMES.forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      [0, 12, 28, 46, 60, 73, 79, 79.75].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const { target } = GRID_BOXES;
        const marks = getMarkInks({ markup, box: target });
        assert.equal(marks.length, 0, `${themeName} ${name} f${frame}`);
      });
    });
  });
});

test("each landmark is found at once in the grid and in the list", () => {
  timingThemes.forEach((themeName) => {
    REGISTRATION_INPUT_NAMES.forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      const ids = getIds(input);
      const contacts = getContacts(input);
      contacts.forEach((contact, index) => {
        [
          [contact - 0.25, index],
          [contact, index + 1],
          [contact + 1, index + 1],
        ].forEach(([frame, count]) => {
          const markup = draw({ input, frame, themeName });
          const where = `${themeName} ${name} f${frame}`;
          const found = ids.slice(0, count);
          const getLabels = (tag: string): string[] => {
            return getTaggedTexts({ markup, name: tag }).map(prop("label"));
          };
          const keys = found.map((_id, key) => {
            return String(key + 1);
          });
          assert.deepEqual(getLabels("data-target-key").sort(), keys, where);
          assert.deepEqual(getLabels("data-list-target-key"), keys, where);
          assert.equal(
            markup.split('data-pair="target"').length - 1,
            input.showCoordinatePairs ? count : 0,
            where,
          );
        });
      });
    });
  });
});

test("a landmark is whole and readable on the frame it is found on", () => {
  timingThemes.forEach((themeName) => {
    REGISTRATION_INPUT_NAMES.forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      getContacts(input).forEach((contact) => {
        const markup = draw({ input, frame: contact, themeName });
        const where = `${themeName} ${name} f${contact}`;
        const marks = getInks({ markup, name: "data-target-mark" });
        assert.ok(marks.length > 0, where);
        marks.forEach(({ opacity }) => {
          assert.ok(opacity >= 0.9, `${where} ${opacity}`);
        });
        listWordOpacities(markup).forEach(({ label, opacity }) => {
          assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
        });
        const [now, whole] = [contact, 110].map((frame) => {
          const picture = draw({ input, frame, themeName });
          return new Map(
            getMarkBoxes({ markup: picture, grid: "target" }).map((box) => {
              const place = `${((box.left + box.right) / 2).toFixed(1)}`;
              return [place, box.right - box.left];
            }),
          );
        });
        now.forEach((width, place) => {
          assert.ok(width >= 0.75 * (whole.get(place) ?? 0), `${where} size`);
        });
      });
    });
  });
});

test("the marks of the second grid stand where the transform puts them", () => {
  assert.deepEqual(
    _getMiddles({
      markup: draw({ input: REGISTRATION_INPUTS.default, frame: 110 }),
      grid: "target",
    }).sort(),
    [
      [30, 20],
      [55, 38.75],
      [40, 50],
    ]
      .map(([x, y]) => {
        return `${(555 + 2.4 * x).toFixed(2)},${(185 + 2.4 * y).toFixed(2)}`;
      })
      .sort(),
  );
  REGISTRATION_INPUT_NAMES.forEach((name) => {
    const input = REGISTRATION_INPUTS[name];
    [110, 150].forEach((frame) => {
      const markup = draw({ input, frame });
      (["source", "target"] as const).forEach((grid) => {
        assert.deepEqual(
          _getMiddles({ markup, grid }).sort(),
          getPointNames({ input, grid }).sort(),
          `${name} ${grid} f${frame}`,
        );
      });
    });
  });
});

test("coordinates that are worked out show no trace of the sums", () => {
  const input = {
    ...makeInputFromPlaces({
      places: [
        [1.1, 0.7],
        [3.3, 10],
      ],
      transform: { scaleX: 1.1, scaleY: 0.3, offsetX: 0.2, offsetY: 0.1 },
    }),
  };
  const text = draw({ input, frame: 110 }).replace(/<[^>]*>/g, "");
  ["(1.1, 0.7)", "(1.41, 0.31)", "(3.3, 10)", "(3.83, 3.1)"].forEach((pair) => {
    assert.ok(text.includes(pair), pair);
  });
});

test("a small coordinate left over from two large numbers is clean as well", () => {
  const input = makeInputFromPlaces({
    places: [
      [96, 90],
      [100, 95],
    ],
    transform: { scaleX: 0.6, scaleY: 0.7, offsetX: -50, offsetY: -48.3 },
  });
  const text = draw({ input, frame: 110 }).replace(/<[^>]*>/g, "");
  ["(7.6, 14.7)", "(10, 18.2)"].forEach((pair) => {
    assert.ok(text.includes(pair), pair);
  });
});

test("a tiny coordinate that is worked out does not turn into nought", () => {
  const input = makeInputFromPlaces({
    places: [
      [3e-14, 1e-101],
      [60, 45],
    ],
    transform: { scaleX: 0.5, scaleY: 0.5, offsetX: 0, offsetY: 0 },
  });
  const text = draw({ input, frame: 110 }).replace(/<[^>]*>/g, "");
  assert.ok(text.includes("(1.5e-14, 5e-102)"));
});

test("a coordinate that is given is written as it is", () => {
  const tiny = 0.0000010000000000000002;
  const input = makeInputFromPlaces({
    places: [
      [tiny, tiny],
      [60, 45],
    ],
    transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
  });
  const markup = draw({ input, frame: 110 });
  const text = markup.replace(/<[^>]*>/g, "");
  assert.equal(text.split(String(tiny)).length - 1, 4);
});

test("two landmarks right beside each other share a mark as well", () => {
  const input = makeInputFromPlaces({
    places: [
      [50, 50],
      [50.5, 50],
    ],
  });
  const markup = draw({ input, frame: 110 });
  (["source", "target"] as const).forEach((grid) => {
    assert.equal(markup.split(`data-${grid}-mark="`).length - 1, 1, grid);
    const keys = getTaggedTexts({ markup, name: `data-${grid}-key` });
    assert.deepEqual(keys.map(prop("label")), ["1", "2"], grid);
  });
});

test("two landmarks on one spot share a mark and keep both names", () => {
  const input = REGISTRATION_INPUTS.changed;
  const at = (frame: number) => {
    const markup = draw({ input, frame });
    return {
      marks: _getMiddles({ markup, grid: "target" }),
      keys: getTaggedTexts({ markup, name: "data-target-key" }).map(
        prop("label"),
      ),
    };
  };
  const spot = `${(555 + 2.4 * 30).toFixed(2)},${(185 + 2.4 * 10).toFixed(2)}`;
  assert.deepEqual(at(79.75), { marks: [], keys: [] });
  assert.deepEqual(at(80), { marks: [spot], keys: ["1"] });
  assert.deepEqual(at(103.75), { marks: [spot], keys: ["1"] });
  assert.deepEqual(at(104), { marks: [spot], keys: ["1", "2"] });
  assert.deepEqual(at(110), { marks: [spot], keys: ["1", "2"] });
  const markup = draw({ input, frame: 110 });
  assert.equal(markup.split('data-target-mark="').length - 1, 1);
  assert.match(markup, /aria-label="Coincident A"/);
  assert.match(markup, /aria-label="Coincident B"/);
  assert.doesNotMatch(markup, /data-coordinate-pair|\(20, 30\)|\(30, 10\)/);
});

test("without pairs only the numbers in brackets are gone", () => {
  (["default", "dense", "stretched"] as const).forEach((name) => {
    const input = REGISTRATION_INPUTS[name];
    [12, 60, 80, 110, 150].forEach((frame) => {
      const shown = draw({ input, frame });
      const hidden = draw({
        input: { ...input, showCoordinatePairs: false },
        frame,
      });
      assert.match(shown, /data-pair="source"/, `${name} f${frame}`);
      assert.equal(
        shown.replace(
          /<g data-coordinate-pair="[^"]*" data-pair="[^"]*">.*?<\/g>/g,
          "",
        ),
        hidden,
        `${name} f${frame}`,
      );
    });
  });
});

test("the list shows no number of the second grid before its landmark is found", () => {
  const input = REGISTRATION_INPUTS.default;
  timingThemes.forEach((themeName) => {
    [
      [12, 0],
      [60, 0],
      [79.75, 0],
      [80, 1],
      [91.75, 1],
      [92, 2],
      [103.75, 2],
      [104, 3],
      [167, 3],
    ].forEach(([frame, count]) => {
      const text = draw({ input, frame, themeName }).replace(/<[^>]*>/g, "");
      const shown = ["(30, 20)", "(55, 38.75)", "(40, 50)"].filter((pair) => {
        return text.includes(pair);
      });
      assert.equal(shown.length, count, `${themeName} f${frame}`);
      ["(10, 20)", "(35, 45)", "(20, 60)"].forEach((pair) => {
        assert.ok(text.includes(pair), `${themeName} f${frame} ${pair}`);
      });
    });
  });
});

test("nought is above and a hundred below in both grids", () => {
  const markup = draw({ input: REGISTRATION_INPUTS.default, frame: 12 });
  const marks = getTaggedTexts({ markup, name: "data-end-mark" });
  (["source", "target"] as const).forEach((grid) => {
    const { left, top, bottom } = GRID_BOXES[grid];
    const getOwn = (name: string) => {
      const [axis, label] = name.split(" ");
      return marks.find(({ tag, label: text }) => {
        return tag === `${grid}:${axis}` && text === label;
      })!;
    };
    assert.ok(getOwn("y 0").x < left && getOwn("y 100").x < left);
    assert.ok(Math.abs(getOwn("y 0").y - top) < 6);
    assert.ok(Math.abs(getOwn("y 100").y - bottom) < 6);
    assert.ok(getOwn("x 0").y < top && getOwn("x 100").y < top);
  });
});

test("the lines of both grids still fade in, and are whole by f46", () => {
  timingThemes.forEach((themeName) => {
    const getFaintest = (frame: number): number => {
      const markup = draw({
        input: REGISTRATION_INPUTS.default,
        frame,
        themeName,
      });
      return Math.min(
        1,
        ...getInks({ markup, name: "data-grid-line" }).map(prop("opacity")),
      );
    };
    assert.equal(getFaintest(46), 1, themeName);
  });
  // A slower theme takes longer over them.
  const [usual, slow] = ["classic", "slowest-everything"].map((themeName) => {
    return draw({ input: REGISTRATION_INPUTS.default, frame: 38, themeName });
  });
  assert.notEqual(slow, usual);
  const markup = draw({ input: REGISTRATION_INPUTS.default, frame: 20 });
  const lines = getInks({ markup, name: "data-grid-line" });
  assert.ok(lines.length > 0);
  lines.forEach(({ opacity }) => {
    assert.ok(opacity > 0 && opacity < 1);
  });
});

test("everything rests from f110 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    REGISTRATION_INPUT_NAMES.forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      const settled = draw({ input, frame: 110, themeName });
      [130, 150, 167].forEach((frame) => {
        assert.equal(
          draw({ input, frame, themeName }),
          settled,
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 47, 63, 12, 80, 104, 73, 91.75, 179, 0, 92.25, 79];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: REGISTRATION_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});

test("quick and slow themes reach the same picture", () => {
  FEW_THEMES.forEach((themeName) => {
    if (themeName === "avandar") {
      return;
    }
    assert.equal(
      draw({ input: REGISTRATION_INPUTS.default, frame: 110, themeName }),
      draw({ input: REGISTRATION_INPUTS.default, frame: 110 }),
      themeName,
    );
  });
});
