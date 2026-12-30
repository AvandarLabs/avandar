import assert from "node:assert/strict";
import test from "node:test";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import {
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { listLineStrikes } from "../../GeometryDetailBudget/__tests__/listLineStrikes";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { KERNEL_INPUT_NAMES, KERNEL_INPUTS, kernelStage } from "./kernelStage";

const { draw, getTheme, paintThemes } = kernelStage;
/** The plot: 280 units each way. */
const PLOT = { left: 180, top: 200, right: 460, bottom: 480 };

function _isNamed(name: string): (ink: Ink) => boolean {
  return ({ data }) => {
    return data[name] !== undefined;
  };
}

KERNEL_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, marks or lines in any theme: ${name}`, () => {
    const input = KERNEL_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [14, 70, 106, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
        assert.deepEqual(listLineStrikes(markup), [], where);
      });
    });
  });
});

test("every word can be read on the ground in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 84, 150].forEach((frame) => {
      const input = KERNEL_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("circles are cut at the plot, points and words are not", () => {
  paintThemes.forEach((themeName) => {
    (["default", "dense", "coarse"] as const).forEach((name) => {
      const input = KERNEL_INPUTS[name];
      [84, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const ink = getPaintedInkFromMarkup(markup);
        const where = `${name} ${themeName} f${frame}`;
        const rims = getUnion(ink.filter(_isNamed("data-kernel-boundary")))!;
        assert.ok(rims.left >= PLOT.left && rims.right <= PLOT.right, where);
        assert.ok(rims.top >= PLOT.top && rims.bottom <= PLOT.bottom, where);
        const points = ink.filter(_isNamed("data-point-position"));
        assert.ok(points.length >= input.points.length, where);
        assert.doesNotMatch(
          markup.split("data-kernel-points")[1],
          /clip-path/,
          where,
        );
      });
    });
  });
  // A point on the edge of the plot is whole.
  const ink = getPaintedInkFromMarkup(
    draw({ frame: 150, input: KERNEL_INPUTS.coarse }),
  );
  const box = getUnion(ink.filter(_isNamed("data-point-position")))!;
  assert.ok(box.right > PLOT.right && box.top < PLOT.top);
});

test("a cell has the color that the scale has at its value", () => {
  // Hand-drawn cells are groups of paths, which take their paint the same way.
  const smoothThemes = paintThemes.filter((themeName) => {
    return getTheme(themeName).semantic.sketch.box.roughness === 0;
  });
  assert.ok(smoothThemes.length > 1);
  smoothThemes.forEach((themeName) => {
    [48, 84, 97, 110, 150].forEach((frame) => {
      const input = KERNEL_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const tags = [...markup.matchAll(/<\w[^>]*>/g)].map(([tag]) => {
        return SvgFrames.getSvgAttributes(tag);
      });
      const stops = tags.filter((tag) => {
        return tag["stop-color"] !== undefined;
      });
      const getScaleOpacity = (share: number): number => {
        const after = stops.findIndex(({ offset }) => {
          return parseFloat(offset) / 100 >= share;
        });
        const [low, high] = [stops[Math.max(0, after - 1)], stops[after]].map(
          (stop) => {
            return {
              at: parseFloat(stop.offset) / 100,
              opacity: Number(stop["stop-opacity"]),
            };
          },
        );
        return low.at === high.at
          ? high.opacity
          : low.opacity +
              ((share - low.at) / (high.at - low.at)) *
                (high.opacity - low.opacity);
      };
      const cells = tags.filter((tag) => {
        return tag["data-cell-intensity"] !== undefined;
      });
      assert.equal(cells.length, 100);
      cells.forEach((cell) => {
        const share = Number(cell["data-cell-intensity"]) / 5;
        const where = `${themeName} f${frame} ${share}`;
        assert.equal(cell.fill, stops[0]["stop-color"], where);
        const expected = getScaleOpacity(share);
        assert.ok(Math.abs(Number(cell["fill-opacity"]) - expected) < 1e-9);
      });
    });
  });
});

test("strong washes fill cells and scale from the same value on", () => {
  const source = getSourceWithThemePatch("classic", {
    other: { video: { semantic: { alpha: { washScale: 1.6 } } } },
  });
  // Two points on one place, whose weights add up to the whole scale.
  const [point] = KERNEL_INPUTS.default.points;
  const input = {
    ...KERNEL_INPUTS.default,
    points: [
      { ...point, x: 45, y: 45, weight: 1 },
      { ...point, id: "same", x: 45, y: 45, weight: 0.6 },
    ],
    legendMaximum: 1.6,
  };
  const request = {
    preset: "kernel-density-spread",
    schemaVersion: 1,
    input,
  } as const;
  const tags = [...drawStock(request, source, 150).matchAll(/<\w[^>]*>/g)].map(
    ([tag]) => {
      return SvgFrames.getSvgAttributes(tag);
    },
  );
  const stops = tags
    .filter((tag) => {
      return tag["stop-color"] !== undefined;
    })
    .map((tag) => {
      return [parseFloat(tag.offset), Number(tag["stop-opacity"])];
    });
  assert.deepEqual(stops, [
    [0, 0],
    [62.5, 1],
    [100, 1],
  ]);
  const opacities = tags.flatMap((tag) => {
    const intensity = tag["data-cell-intensity"];
    return intensity === undefined
      ? []
      : [[Number(intensity), Number(tag["fill-opacity"])]];
  });
  opacities.forEach(([intensity, opacity]) => {
    assert.ok(Math.abs(opacity - Math.min(1, intensity)) < 1e-9);
  });
  assert.ok(
    opacities.some(([intensity]) => {
      return intensity > 1;
    }),
  );
});

test("hand-drawn circles, points and cells keep their places", () => {
  const roughThemes = paintThemes.filter((themeName) => {
    return getTheme(themeName).semantic.sketch.shape.roughness > 0;
  });
  assert.ok(roughThemes.length > 0);
  const input = KERNEL_INPUTS.default;
  roughThemes.forEach((themeName) => {
    const rough = getPaintedInkFromMarkup(
      draw({ frame: 70, input, themeName }),
    );
    const smooth = getPaintedInkFromMarkup(draw({ frame: 70, input }));
    ["data-kernel-boundary", "data-point-position", "data-kernel-plot"].forEach(
      (name) => {
        const [drawn, exact] = [rough, smooth].map((ink) => {
          return getUnion(ink.filter(_isNamed(name)));
        });
        assert.ok(drawn && exact, `${themeName} ${name}`);
        (["left", "right", "top", "bottom"] as const).forEach((side) => {
          // The heaviest line adds 2 units on each side, a wobble 1.5.
          const distance = Math.abs(drawn[side] - exact[side]);
          assert.ok(distance <= 4, `${themeName} ${name} ${side} ${distance}`);
        });
      },
    );
  });
});

test("no cone and no slanted line lies over the points", () => {
  [30, 60, 106, 150].forEach((frame) => {
    const markup = draw({ frame, input: KERNEL_INPUTS.default });
    assert.doesNotMatch(markup, /data-cone/);
    const slanted = getPaintedInkFromMarkup(
      markup.replace(/<circle[^>]*>(<\/circle>)?/g, ""),
    ).filter((ink) => {
      const isPart = ink.color !== "none" && ink.data["data-kernel-plot"];
      return (
        isPart &&
        ink.data["data-cell-intensity"] === undefined &&
        ink.right - ink.left > 4 &&
        ink.bottom - ink.top > 4
      );
    });
    assert.deepEqual(slanted, [], `f${frame}`);
  });
});

test("the points stay where they are, on top, in every frame", () => {
  const getPoints = (frame: number): Ink[] => {
    const input = KERNEL_INPUTS.default;
    return getPaintedInkFromMarkup(draw({ frame, input })).filter(
      _isNamed("data-point-position"),
    );
  };
  const first = getPoints(12);
  [40, 84, 106, 150].forEach((frame) => {
    assert.deepEqual(getPoints(frame), first);
  });
  const markup = draw({ frame: 150, input: KERNEL_INPUTS.default });
  ["data-cell-intensity", "data-marked-cell", "data-kernel-boundary"].forEach(
    (name) => {
      assert.ok(
        markup.lastIndexOf(name) < markup.indexOf("data-point-position"),
        name,
      );
    },
  );
});
