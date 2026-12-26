import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  FEW_THEMES,
  getInks,
  getOverlayLines,
  getTaggedTexts,
  GRID_BOXES,
  REGISTRATION_INPUT_NAMES,
  REGISTRATION_INPUTS,
  registrationStage,
  UNIT,
  type OverlayLine,
} from "./registrationStage";
import type { Input } from "../CoordinateFrameRegistration.schema";

const { draw, timingThemes } = registrationStage;

const TICKS = [0, 20, 40, 60, 80, 100];

/** The lines that lie in the first grid, by the transform itself. */
function _getExpectedLines({
  transform: { scaleX, scaleY, offsetX, offsetY },
}: Readonly<Input>): Array<Pick<OverlayLine, "axis" | "value" | "at">> {
  return [
    { axis: "x", scale: scaleX, offset: offsetX } as const,
    { axis: "y", scale: scaleY, offset: offsetY } as const,
  ].flatMap(({ axis, scale, offset }) => {
    return TICKS.map((value) => {
      return { axis, value, at: (value - offset) / scale };
    }).filter(({ at }) => {
      return at >= -1e-9 && at <= 100 + 1e-9;
    });
  });
}

/** Every line by its name, for example `x:40`. */
function _getPlaces(lines: readonly OverlayLine[]): Map<string, number> {
  return new Map(
    lines.map(({ axis, value, at }) => {
      return [`${axis}:${value}`, at];
    }),
  );
}

test("the lines of the second grid rest where the transform puts them", () => {
  timingThemes.forEach((themeName) => {
    if (["rough-lines", "wildest-lines"].includes(themeName)) {
      return;
    }
    REGISTRATION_INPUT_NAMES.forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      const expected = _getExpectedLines(input);
      [73, 80, 110, 150].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        const lines = getOverlayLines(draw({ input, frame, themeName }));
        assert.equal(lines.length, expected.length, where);
        expected.forEach(({ axis, value, at }) => {
          const line = lines.find((candidate) => {
            return candidate.axis === axis && candidate.value === value;
          });
          assert.ok(line, `${where} has no line for ${axis} ${value}`);
          assert.ok(Math.abs(line.at - at) < 0.3, `${where} ${line.at} ${at}`);
        });
      });
    });
  });
});

test("forty across and twenty down of B stand on twenty of A on f73", () => {
  const markup = draw({ input: REGISTRATION_INPUTS.default, frame: 73 });
  const places = _getPlaces(getOverlayLines(markup));
  assert.ok(Math.abs(places.get("x:40")! - 20) < 1e-6);
  assert.ok(Math.abs(places.get("y:20")! - 20) < 1e-6);
  const numbers = getTaggedTexts({ markup, name: "data-overlay-number" });
  const across = numbers.find(({ tag }) => {
    return tag === "x:40";
  })!;
  const down = numbers.find(({ tag }) => {
    return tag === "y:20";
  })!;
  assert.deepEqual([across.label, down.label], ["40", "20"]);
  assert.ok(Math.abs(across.x - (GRID_BOXES.source.left + 20 * UNIT)) < 1e-6);
  // The middle of the digits is on the line.
  assert.ok(Math.abs(down.y - (GRID_BOXES.source.top + 20 * UNIT)) < 6);
});

test("the second grid is not over the first one before its cue", () => {
  timingThemes.forEach((themeName) => {
    REGISTRATION_INPUT_NAMES.forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      [0, 12, 30, 46, 46.75].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        assert.doesNotMatch(
          markup,
          /data-overlay/,
          `${themeName} ${name} f${frame}`,
        );
      });
      const cue = draw({ input, frame: 47, themeName });
      const lines = getOverlayLines(cue);
      assert.ok(lines.length > 0, `${themeName} ${name} f47`);
      lines.forEach(({ opacity }) => {
        assert.ok(opacity > 0, `${themeName} ${name} f47`);
      });
    });
  });
});

test("the second grid sets out as if both had the same numbers and never turns back", () => {
  [...new Set([...FEW_THEMES, ...timingThemes])].forEach((themeName) => {
    if (["rough-lines", "wildest-lines"].includes(themeName)) {
      return;
    }
    (["default", "stretched", "mostlyOutside", "negativeOffsets"] as const)
      .map((name) => {
        return { name, input: REGISTRATION_INPUTS[name] };
      })
      .forEach(({ name, input }) => {
        const where = `${themeName} ${name}`;
        const isFine = FEW_THEMES.includes(themeName);
        const frames = getQuarterFrames({ from: 47, to: 73 })
          .filter((frame) => {
            return isFine || Number.isInteger(frame);
          })
          .map((frame) => {
            const markup = draw({ input, frame, themeName });
            return _getPlaces(getOverlayLines(markup));
          });
        TICKS.slice(1, -1).forEach((value) => {
          assert.ok(
            Math.abs(frames[0].get(`x:${value}`)! - value) < 1e-6,
            `${where} x:${value} starts elsewhere`,
          );
        });
        _getExpectedLines(input).forEach(({ axis, value, at }) => {
          const places = frames.map((frame) => {
            return frame.get(`${axis}:${value}`)!;
          });
          const way = Math.sign(at - value);
          const steps = places.slice(1).map((place, index) => {
            return (place - places[index]) * way;
          });
          assert.ok(
            steps.every((step) => {
              return step >= -1e-6;
            }),
            `${where} ${axis}:${value} runs back`,
          );
        });
      });
  });
});

test("the second grid slides into its place without a jump", () => {
  FEW_THEMES.forEach((themeName) => {
    const input = REGISTRATION_INPUTS.default;
    const places = [70, 71, 72, 73].map((frame) => {
      const lines = getOverlayLines(draw({ input, frame, themeName }));
      return _getPlaces(lines).get("x:60")!;
    });
    const [before, last] = [places[1] - places[2], places[2] - places[3]];
    assert.ok(last <= 1.5 * before + 1e-6, `${themeName} ${before} ${last}`);
  });
});

test("grids with the same numbers only light up", () => {
  FEW_THEMES.forEach((themeName) => {
    (["corners", "minimum"] as const).forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      getQuarterFrames({ from: 47, to: 80 }).forEach((frame) => {
        const lines = getOverlayLines(draw({ input, frame, themeName }));
        assert.equal(lines.length, 12, `${themeName} ${name} f${frame}`);
        lines.forEach(({ value, at }) => {
          // Half of a line on the edge may be cut.
          assert.ok(Math.abs(at - value) < 0.3, `${themeName} f${frame}`);
        });
      });
    });
  });
});

test("every number of the second grid is readable on f73 and stays so", () => {
  timingThemes.forEach((themeName) => {
    REGISTRATION_INPUT_NAMES.forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      const markup = draw({ input, frame: 73, themeName });
      const where = `${themeName} ${name}`;
      const start = markup.indexOf('<g data-overlay-numbers=""');
      assert.ok(start > 0, `${where} has numbers`);
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
      getOverlayLines(markup).forEach(({ axis, value, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${axis}:${value} ${opacity}`);
      });
    });
  });
});

test("every line has its number, and a number stands on its line", () => {
  (["default", "stretched", "negativeOffsets", "corners"] as const).forEach(
    (name) => {
      const input = REGISTRATION_INPUTS[name];
      [60, 66, 73, 110].forEach((frame) => {
        const markup = draw({ input, frame });
        const lines = _getPlaces(getOverlayLines(markup));
        const numbers = getTaggedTexts({ markup, name: "data-overlay-number" });
        numbers.forEach(({ tag, label, x }) => {
          const [axis, value] = tag.split(":");
          assert.equal(label, value, `${name} f${frame}`);
          assert.ok(lines.has(tag), `${name} f${frame} ${tag}`);
          if (axis === "x") {
            const place = GRID_BOXES.source.left + lines.get(tag)! * UNIT;
            assert.ok(Math.abs(x - place) < 0.6, `${name} f${frame} ${tag}`);
          }
        });
        if (frame >= 73) {
          assert.equal(numbers.length, lines.size, `${name} f${frame}`);
        }
      });
    },
  );
});

test("the edges are named where most lines of the second grid lie outside", () => {
  const { mostlyOutside, default: usual, stretched } = REGISTRATION_INPUTS;
  const getEdges = ({
    input,
    frame,
  }: Readonly<{ input: Input; frame: number }>): string[] => {
    return getTaggedTexts({
      markup: draw({ input, frame }),
      name: "data-overlay-edge",
    }).map(({ tag, label }) => {
      return `${tag} ${label}`;
    });
  };
  [73, 110, 150].forEach((frame) => {
    assert.deepEqual(getEdges({ input: mostlyOutside, frame }), [
      "x:0 50",
      "x:100 75",
      "y:0 50",
      "y:100 75",
    ]);
    assert.deepEqual(getEdges({ input: usual, frame }), []);
    assert.deepEqual(getEdges({ input: stretched, frame }), []);
  });
  // On the way there an edge names what is at it, not what will be.
  assert.deepEqual(getEdges({ input: mostlyOutside, frame: 47 }), [
    "x:0 0",
    "x:100 100",
    "y:0 0",
    "y:100 100",
  ]);
});

test("the lines of the second grid are cut at the frame of the first one", () => {
  const { source } = GRID_BOXES;
  registrationStage.themeNames.forEach((themeName) => {
    (["default", "mostlyOutside", "stretched"] as const).forEach((name) => {
      const input = REGISTRATION_INPUTS[name];
      [47, 55, 60, 65, 70, 73, 110].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${themeName} ${name} f${frame}`;
        const lines = getInks({ markup, name: "data-overlay-line" });
        assert.ok(lines.length > 0, where);
        // Half of the heaviest line that the frame itself has.
        const [left, top] = [source.left - 2.5, source.top - 2.5];
        const [right, bottom] = [source.right + 2.5, source.bottom + 2.5];
        lines.forEach((line) => {
          assert.ok(line.left >= left && line.right <= right, where);
          assert.ok(line.top >= top && line.bottom <= bottom, where);
        });
      });
    });
  });
});

test("the lines pass under every point and every number", () => {
  REGISTRATION_INPUT_NAMES.forEach((name) => {
    const input = REGISTRATION_INPUTS[name];
    [47, 60, 73, 110].forEach((frame) => {
      const markup = draw({ input, frame });
      const lines = markup.lastIndexOf('data-overlay-line="');
      const marks = markup.indexOf('data-source-mark="');
      assert.ok(lines > 0 && marks > lines, `${name} f${frame}`);
      assert.ok(getPaintedInkFromMarkup(markup).length > 0);
    });
  });
});
