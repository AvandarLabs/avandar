import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  BUFFER_INPUT_NAMES,
  BUFFER_INPUTS,
  bufferStage,
  FEW_THEMES,
  getCopies,
  getCount,
  getInks,
  getInsideIndices,
} from "./bufferStage";
import { _getVisibleRowKeys } from "./DistanceBufferEnvelopeTestHelpers";
import type { Input } from "../DistanceBufferEnvelope.schema";

const { draw, makeElement, timingThemes } = bufferStage;

function _getLines({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>) {
  return [...markup.matchAll(new RegExp(`<line[^>]*${mark}[^>]*>`, "g"))].map(
    ([tag]) => {
      const [x1, y1, x2, y2, opacity] = ["x1", "y1", "x2", "y2", "opacity"].map(
        (name) => {
          const value = tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
          return value === undefined ? undefined : Number(value);
        },
      );
      return {
        dx: x2! - x1!,
        dy: y2! - y1!,
        opacity: opacity ?? 1,
      };
    },
  );
}

/** What the marks of all locations look like, without where they are. */
function _getMarkLooks(markup: string): Set<string> {
  return new Set(
    getInks({ markup, mark: "data-location-position" }).map((ink) => {
      const size = [ink.right - ink.left, ink.bottom - ink.top].map((side) => {
        return side.toFixed(3);
      });
      return `${size.join("x")} ${ink.color} ${ink.opacity}`;
    }),
  );
}

test("all points look alike and nothing is counted until the circle is closed", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed", "dense"] as const).forEach((name) => {
      const input = BUFFER_INPUTS[name];
      const first = _getMarkLooks(draw({ input, frame: 12, themeName }));
      [0, 12, 28, 41, 55, 69, 83, 89, 89.75].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(_getMarkLooks(markup), first, where);
        // One look: the fill and the outline of the same mark.
        assert.ok(first.size <= 2, `${where} ${[...first].join(", ")}`);
        assert.equal(getInks({ markup, mark: "data-judged" }).length, 0, where);
        assert.equal(getCount(markup), undefined, where);
        assert.equal(getCopies(markup).length, 0, where);
      });
    });
  });
});

test("the arm keeps the length of the radius all the way round", () => {
  timingThemes.forEach((themeName) => {
    const input = BUFFER_INPUTS.default;
    const getArms = (frame: number) => {
      const markup = draw({ input, frame, themeName });
      return _getLines({ markup, mark: "data-compass-arm" });
    };
    if (["rough-lines", "wildest-lines"].includes(themeName)) {
      return;
    }
    assert.equal(getArms(38.75).length, 0, `${themeName} is early`);
    const angles = getQuarterFrames({ from: 39, to: 89 }).map((frame) => {
      const [arm, ...rest] = getArms(frame);
      const where = `${themeName} f${frame}`;
      assert.ok(arm && rest.length === 0, where);
      assert.ok(Math.abs(Math.hypot(arm.dx, arm.dy) - 108) < 1e-6, where);
      assert.ok(arm.opacity >= 0.9, `${where} ${arm.opacity}`);
      return Math.atan2(arm.dy, arm.dx);
    });
    // It starts on the ruler and ends there, and never turns back.
    assert.ok(Math.abs(angles[0]) < 1e-6, themeName);
    assert.ok(Math.abs(angles[angles.length - 1]) < 1e-6, themeName);
    const turned = angles.slice(1).reduce((sum, angle, index) => {
      const step = angle - angles[index];
      const forward = step < -Math.PI ? step + 2 * Math.PI : step;
      assert.ok(forward >= -1e-9, `${themeName} turns back`);
      return sum + forward;
    }, 0);
    assert.ok(Math.abs(turned - 2 * Math.PI) < 1e-6, `${themeName} ${turned}`);
  });
});

test("the line of the circle ends where the arm points", () => {
  const input = BUFFER_INPUTS.default;
  FEW_THEMES.forEach((themeName) => {
    [45, 52, 60, 64, 70, 80].forEach((frame) => {
      const markup = draw({ input, frame, themeName });
      const [{ dx, dy }] = _getLines({ markup, mark: "data-compass-arm" });
      const offset = Number(
        markup.match(
          /<circle[^>]*data-buffer-circle[^>]*stroke-dashoffset="([^"]*)"/,
        )![1],
      );
      const angle = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1;
      const drawn = (1 - offset) % 1;
      assert.ok(Math.abs(angle - drawn) < 1e-6, `${themeName} f${frame}`);
    });
  });
});

test("no line paints a dot before it has a length", () => {
  FEW_THEMES.concat("rough-lines", "thickest-lines").forEach((themeName) => {
    (["default", "dense", "minimum", "changed"] as const).forEach((name) => {
      const input = BUFFER_INPUTS[name];
      getQuarterFrames({ from: 0, to: 50 }).forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${themeName} ${name} f${frame}`;
        const count = (mark: string) => {
          return markup.split(mark).length - 1;
        };
        if (frame < 39) {
          assert.equal(count("data-buffer-circle"), 0, `${where} circle`);
          assert.equal(count("data-compass-arm"), 0, `${where} arm`);
        }
        if (frame < 13) {
          assert.equal(count("data-radius-ruler"), 0, `${where} ruler`);
        }
        assert.doesNotMatch(markup, /stroke-dashoffset="1"/, where);
        [...markup.matchAll(/<line[^>]*>/g)].forEach(([tag]) => {
          const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((side) => {
            return tag.match(new RegExp(` ${side}="([^"]*)"`))![1];
          });
          assert.ok(x1 !== x2 || y1 !== y2, `${where} ${tag}`);
        });
      });
    });
  });
});

test("every point is judged at once on f90, and by its shape as well", () => {
  timingThemes.forEach((themeName) => {
    BUFFER_INPUT_NAMES.forEach((name) => {
      const input: Input = BUFFER_INPUTS[name];
      const inside = getInsideIndices(input);
      const expected = input.locations.map((_, index) => {
        return inside.includes(index) ? "inside" : "outside";
      });
      const getJudged = (frame: number) => {
        const markup = draw({ input, frame, themeName });
        return [
          ...markup.matchAll(
            /<g[^>]*data-judged="([^"]*)"[^>]*opacity="([^"]*)"[^>]*><(\w+)/g,
          ),
        ].map(([, verdict, opacity, shape]) => {
          return { verdict, opacity: Number(opacity), shape };
        });
      };
      const where = `${themeName} ${name}`;
      assert.equal(getJudged(89.75).length, 0, where);
      [90, 100, 109, 142, 165].forEach((frame) => {
        const judged = getJudged(frame);
        assert.deepEqual(
          judged.map(({ verdict }) => {
            return verdict;
          }),
          expected,
          `${where} f${frame}`,
        );
        judged.forEach(({ verdict, opacity, shape }) => {
          assert.ok(opacity > 0, `${where} f${frame}`);
          assert.ok(frame === 90 || opacity === 1, `${where} f${frame}`);
          assert.equal(shape, verdict === "inside" ? "circle" : "rect", where);
        });
      });
    });
  });
});

test("without distances no number names one and the radius stays", () => {
  [12, 100, 150].forEach((frame) => {
    const { default: shown, changed: hidden } = BUFFER_INPUTS;
    assert.match(draw({ input: shown, frame }), /data-distance-label/);
    const markup = draw({ input: hidden, frame });
    assert.doesNotMatch(markup, /data-distance-label|data-distance-line/);
    assert.match(markup, /r = 10/);
  });
});

test("everything rests from f143 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    BUFFER_INPUT_NAMES.forEach((name) => {
      const input = BUFFER_INPUTS[name];
      const settled = draw({ input, frame: 143, themeName });
      [150, 167].forEach((frame) => {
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
  const order = [150, 42, 77, 12, 91, 118, 101, 131, 179, 0, 55, 112.25];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: BUFFER_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
