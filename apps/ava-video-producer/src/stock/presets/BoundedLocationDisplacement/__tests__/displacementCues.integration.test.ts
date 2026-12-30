import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { getChartSource } from "../../../__tests__/chartSlots.fixtures";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  DISPLACEMENT_INPUT_NAMES,
  DISPLACEMENT_INPUTS,
  displacementStage,
} from "./displacementStage";
import type { Input } from "../BoundedLocationDisplacement.schema";

const { draw, makeElement, timingThemes } = displacementStage;
type Shot = { input?: Input; frame: number; themeName?: string };
type Tag = Record<string, string>;

function _draw({
  input = DISPLACEMENT_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The attributes of every element of a drawing with a `data-*` name. */
function _getTagsFromMarkup({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Tag[] {
  return [...markup.matchAll(/<\w[^>]*>/g)].flatMap(([tag]) => {
    return tag.includes(` ${name}="`) ? [SvgFrames.getSvgAttributes(tag)] : [];
  });
}

function _listTags({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): Tag[] {
  return _getTagsFromMarkup({ markup: _draw(shot), name });
}

/** Every quarter frame of the default, and some whole frames of the others. */
function _getFrames({
  name,
  ...span
}: Readonly<{ name: string; from: number; to: number }>): number[] {
  return getQuarterFrames(span).filter((frame) => {
    return name === "default" || (frame - span.from) % 3 === 0;
  });
}

function _listLabels(shot: Readonly<Shot>): string[] {
  return listWordOpacities(_draw(shot)).map(({ label }) => {
    return label;
  });
}

/** Everything the display side draws, up to the end of its group. */
function _getDisplayMarkup(shot: Readonly<Shot>): string {
  const markup = _draw(shot);
  const start = markup.indexOf("<g data-display-map");
  assert.ok(start >= 0);
  const tags = [...markup.slice(start).matchAll(/<(\/?)g\b[^>]*?(\/?)>/g)];
  const { end } = tags.reduce(
    (state, { 1: isClosing, 2: isEmpty, 0: tag, index }) => {
      if (state.end) {
        return state;
      }
      const depth = state.depth + (isClosing ? -1 : isEmpty ? 0 : 1);
      return { depth, end: depth === 0 ? index + tag.length : 0 };
    },
    { depth: 0, end: 0 },
  );
  return markup.slice(start, start + end);
}

/** The same places on display, from other true places. */
function _withOtherSources(input: Input): Input {
  return {
    ...input,
    locations: input.locations.map((location, index) => {
      const shift = { x: index % 2 ? -0.7 : 0.3, y: index % 2 ? 0.1 : -0.6 };
      return {
        ...location,
        x: location.x + shift.x,
        y: location.y + shift.y,
        offsetX: location.offsetX - shift.x,
        offsetY: location.offsetY - shift.y,
      };
    }),
  };
}

test("both maps have one scale across and down, inside equal frames", () => {
  timingThemes.forEach((themeName) => {
    const input = DISPLACEMENT_INPUTS.default;
    const listCenters = (name: string): number[][] => {
      return _listTags({ input, frame: 150, themeName, name }).map((tag) => {
        return [Number(tag.cx), Number(tag.cy)];
      });
    };
    const [display, moved, source] = [
      "data-public-position",
      "data-local-moved",
      "data-local-original",
    ].map(listCenters);
    const [across, down] = [0, 1].map((axis) => {
      const distance = [65 - 36, 63 - 44][axis];
      return (display[1][axis] - display[0][axis]) / distance;
    });
    assert.ok(Math.abs(across - down) < 1e-9, `${themeName} one scale`);
    const steps = [
      [6, 4],
      [-5, 3],
    ];
    steps.forEach((step, index) => {
      [0, 1].forEach((axis) => {
        const drawn = moved[index][axis] - source[index][axis];
        assert.ok(Math.abs(drawn - step[axis] * across) < 1e-9, themeName);
        const shift = display[index][axis] - moved[index][axis];
        const usual = display[0][axis] - moved[0][axis];
        assert.ok(Math.abs(shift - usual) < 1e-9, themeName);
      });
    });
    assert.equal(display[0][1], moved[0][1], "the maps stand side by side");
  });
});

test("the points move one after the other, each ring only at the end of its line", () => {
  timingThemes.forEach((themeName) => {
    DISPLACEMENT_INPUT_NAMES.forEach((name) => {
      const input = DISPLACEMENT_INPUTS[name];
      const moving = input.locations.filter(({ offsetX, offsetY }) => {
        return offsetX !== 0 || offsetY !== 0;
      });
      const shoot = (frame: number) => {
        const markup = _draw({ input, frame, themeName });
        return {
          lines: _getTagsFromMarkup({ markup, name: "data-local-offset" }),
          rings: _getTagsFromMarkup({ markup, name: "data-local-moved" }),
        };
      };
      const where = `${name} ${themeName}`;
      const start = shoot(35.75);
      assert.equal(start.lines.length + start.rings.length, 0, where);
      const isFirstMoving = moving[0] === input.locations[0];
      assert.equal(shoot(36).lines.length, isFirstMoving ? 1 : 0, where);
      assert.ok(shoot(78).lines.length === moving.length, where);
      assert.equal(shoot(78).rings.length, input.locations.length, where);
      const ends = new Map(
        shoot(78).lines.map((line) => {
          return [line["data-local-offset"], `${line.x2} ${line.y2}`];
        }),
      );
      _getFrames({ name, from: 36, to: 78 }).forEach((frame) => {
        const { lines, rings } = shoot(frame);
        const settled = new Set(
          rings.map((ring) => {
            return ring["data-local-moved"];
          }),
        );
        lines.forEach((line, index) => {
          const id = line["data-local-offset"];
          const isWhole = `${line.x2} ${line.y2}` === ends.get(id);
          assert.ok(!settled.has(id) || isWhole, `${where} f${frame} ring`);
          assert.ok(
            index === lines.length - 1 || isWhole,
            `${where} f${frame} one at a time`,
          );
        });
      });
    });
  });
});

test("a distance and its bound stand in the row once the line has settled", () => {
  timingThemes.forEach((themeName) => {
    const listAt = ({
      name = "default",
      frame = 78,
    }: Readonly<{
      name?: keyof typeof DISPLACEMENT_INPUTS;
      frame?: number;
    }>) => {
      const input = DISPLACEMENT_INPUTS[name];
      return _listLabels({ input, frame, themeName }).filter((label) => {
        return /[≤=]/.test(label);
      });
    };
    assert.deepEqual(listAt({ frame: 35.75 }), [], themeName);
    assert.deepEqual(listAt({}), ["7.21 ≤ 10", "5.83 ≤ 10"], themeName);
    assert.deepEqual(listAt({ name: "changed" }), ["0 ≤ 10", "5.83 ≤ 10"]);
    assert.deepEqual(listAt({ name: "dense" }), [
      "10 = 10",
      "10 = 10",
      "10 = 10",
    ]);
    assert.deepEqual(listAt({ name: "minimum" }), ["0 ≤ 1e-12"]);
    [35, 78, 109, 150].forEach((frame) => {
      listWordOpacities(_draw({ frame, themeName })).forEach(
        ({ label, opacity }) => {
          assert.ok(opacity >= 0.9, `${themeName} f${frame} ${label}`);
        },
      );
    });
  });
});

test("the sign compares the exact values, also where two decimals look alike", () => {
  const getText = ([offsetX, radiusUnits]: readonly [
    number,
    number,
  ]): string => {
    const [location] = DISPLACEMENT_INPUTS.single.locations;
    const input: Input = {
      ...DISPLACEMENT_INPUTS.single,
      radiusUnits,
      locations: [{ ...location, offsetX, offsetY: 0 }],
    };
    return _listLabels({ input, frame: 150 }).find((label) => {
      return /[≤=]/.test(label);
    })!;
  };
  assert.equal(getText([9.999, 10]), "≈ 10 ≤ 10");
  assert.equal(getText([10, 10]), "10 = 10");
  assert.equal(getText([7.123456, 7.123456]), "7.12 = 7.12");
  assert.equal(getText([1e-13, 1e-12]), "1e-13 ≤ 1e-12");
});

test("no display mark comes before its line has settled, and all are there at f109", () => {
  timingThemes.forEach((themeName) => {
    DISPLACEMENT_INPUT_NAMES.forEach((name) => {
      const input = DISPLACEMENT_INPUTS[name];
      const list = (frame: number): { marks: string[]; lit: string[] } => {
        const markup = _draw({ input, frame, themeName });
        const getValues = (attribute: string): string[] => {
          return _getTagsFromMarkup({ markup, name: attribute }).map((tag) => {
            return tag[attribute];
          });
        };
        return {
          marks: getValues("data-public-position"),
          lit: getValues("data-row-given"),
        };
      };
      const where = `${name} ${themeName}`;
      assert.deepEqual(list(78.75).marks, [], where);
      _getFrames({ name, from: 79, to: 109 }).forEach((frame) => {
        const { marks, lit } = list(frame);
        // The row of the true place and the row on display light up with it.
        assert.deepEqual(
          lit,
          [...marks, ...marks],
          `${where} f${frame} rows and marks`,
        );
        assert.deepEqual(
          marks,
          input.locations.slice(0, marks.length).map(({ id }) => {
            return id;
          }),
        );
      });
      assert.equal(list(109).marks.length, input.locations.length, where);
    });
  });
});

test("the display side is the same for every true place behind it", () => {
  timingThemes.forEach((themeName) => {
    (["default", "crowded"] as const).forEach((name) => {
      const input = DISPLACEMENT_INPUTS[name];
      const other = _withOtherSources(input);
      [12, 35, 57, 78, 79, 84.5, 95, 109, 150, 165].forEach((frame) => {
        assert.equal(
          _getDisplayMarkup({ input: other, frame, themeName }),
          _getDisplayMarkup({ input, frame, themeName }),
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the display side holds no true place, no line and no distance", () => {
  DISPLACEMENT_INPUT_NAMES.forEach((name) => {
    const input = DISPLACEMENT_INPUTS[name];
    [35, 78, 109, 150].forEach((frame) => {
      const markup = _getDisplayMarkup({ input, frame });
      assert.doesNotMatch(markup, /<line|<path|data-local/, name);
      assert.doesNotMatch(markup, /[≤=≈] \d/, name);
      input.locations.forEach(({ x, y, offsetX, offsetY }) => {
        const distance = Math.hypot(offsetX, offsetY);
        if (distance > 0) {
          assert.ok(!markup.includes(`"${x},${y}"`), name);
          assert.ok(!markup.includes(String(distance.toFixed(2))), name);
        }
      });
    });
  });
});

test("the text entries of the display side do not tell the true place", () => {
  const listSlots = (input: Input): string[] => {
    const slots: string[] = [];
    getRenderedTextFitReport({
      request: {
        preset: "bounded-location-displacement",
        schemaVersion: 1,
        input,
      },
      outerSource: getChartSource(),
      frames: [150],
      onSlot: (slot) => {
        slots.push(JSON.stringify(slot));
      },
    });
    return slots.filter((slot) => {
      return /"slotId":"locations\.\d\.(public|label|approximate)/.test(slot);
    });
  };
  const { default: input } = DISPLACEMENT_INPUTS;
  const slots = listSlots(input);
  assert.ok(slots.length >= 2 * 4, `${slots.length} entries`);
  assert.deepEqual(listSlots(_withOtherSources(input)), slots);
});

test("without a distance there is one place and no line", () => {
  const input = DISPLACEMENT_INPUTS.changed;
  [36, 50, 78, 150].forEach((frame) => {
    const lines = _listTags({ input, frame, name: "data-local-offset" });
    assert.ok(
      lines.every((line) => {
        return line["data-local-offset"] !== "a";
      }),
    );
  });
  const originals = { input, frame: 150, name: "data-local-original" };
  assert.equal(_listTags(originals).length, 0);
  const shown = { ...input, showLocalOriginal: true };
  const [original] = _listTags({ ...originals, input: shown });
  const [moved] = _listTags({
    input: shown,
    frame: 150,
    name: "data-local-moved",
  });
  assert.deepEqual([original.cx, original.cy], [moved.cx, moved.cy]);
});

test("no circle shows the bound, on either map", () => {
  DISPLACEMENT_INPUT_NAMES.forEach((name) => {
    const markup = _draw({ input: DISPLACEMENT_INPUTS[name], frame: 150 });
    [...markup.matchAll(/<circle[^>]*? r="([\d.]+)"/g)].forEach(([, r]) => {
      assert.ok(Number(r) <= 15, `${name} ${r}`);
    });
  });
});

test("an unnamed location is told by its number alone", () => {
  const input = DISPLACEMENT_INPUTS.crowded;
  const threes = _listLabels({ input, frame: 150 }).filter((label) => {
    return label === "3";
  });
  // On both maps and in both lists.
  assert.equal(threes.length, 4);
});

test("everything rests from f110 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    DISPLACEMENT_INPUT_NAMES.forEach((name) => {
      const input = DISPLACEMENT_INPUTS[name];
      const settled = _draw({ input, frame: 110, themeName });
      [130.25, 150, 167].forEach((frame) => {
        assert.equal(_draw({ input, frame, themeName }), settled, name);
      });
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 45, 62, 79, 12, 109, 78, 84.5, 179, 0, 36, 98];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = DISPLACEMENT_INPUTS.dense;
    const element = makeElement({ frame, input });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
