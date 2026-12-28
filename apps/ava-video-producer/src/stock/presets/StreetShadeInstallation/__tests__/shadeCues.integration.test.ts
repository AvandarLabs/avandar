import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawShade,
  getMarkedInk,
  SHADE_INPUT_NAMES,
  SHADE_INPUTS,
  shadeStage,
  type Shot,
} from "./shadeStage";

const { timingThemes } = shadeStage;

/** The words of a frame. */
function _listWords(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawShade(shot)).map(({ label }) => {
    return label;
  });
}

/** The amounts and signs of a frame in reading order. */
function _listFigures(shot: Readonly<Shot>): string {
  return getWordsFromMarkup(drawShade(shot))
    .filter(({ label, left }) => {
      return /^[+=\d][\d.e-]*$/u.test(label) && left > 280;
    })
    .sort((first, second) => {
      return first.top - second.top || first.left - second.left;
    })
    .map(({ label }) => {
      return label;
    })
    .join(" ");
}

/** The width of each strip of added shade, in authored order. */
function _getStripWidths(shot: Readonly<Shot>): number[] {
  return [...drawShade(shot).matchAll(/<rect[^>]*data-footprint="[^>]*>/g)]
    .map(([strip]) => {
      const [, index] = strip.match(/data-footprint="([^"]*)"/)!;
      const [, width] = strip.match(/ width="([^"]*)"/)!;
      return { index: Number(index), width: Number(width) };
    })
    .sort((first, second) => {
      return first.index - second.index;
    })
    .map(({ width }) => {
      return width;
    });
}

test("amounts wait for the last strip, and the total for the amounts", () => {
  const steps = [
    { figures: "", frames: [0, 14, 30, 60, 94, 94.75] },
    { figures: "20 30 50 50 20 30 50 50", frames: [95, 99, 104.75] },
    {
      figures: "20 30 50 50 20 30 50 50 = 100 + 100",
      frames: [105, 116, 150, 167],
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

test("the total names the sites it is about, and their whole area", () => {
  const before = _listWords({ frame: 104.75 });
  assert.ok(!before.join(" ").includes("Total across"));
  const words = _listWords({ frame: 116 });
  assert.ok(words.includes("Total across 2 sites"));
  assert.ok(words.includes("200 m2"));
  const { zones } = SHADE_INPUTS.default;
  const input = {
    ...SHADE_INPUTS.default,
    zones: [zones[0]],
    installations: [SHADE_INPUTS.default.installations[0]],
  };
  assert.ok(_listWords({ frame: 116, input }).includes("Total across 1 site"));
});

test("each site shows its own amounts, with a total or without", () => {
  assert.equal(
    _listFigures({ frame: 150, input: SHADE_INPUTS.changed }),
    "20 60 80 20 20 30 50 50 = 130 + 70",
  );
  const input = SHADE_INPUTS.zeroAdded;
  assert.equal(_listFigures({ frame: 150, input }), "20 0 20 80 20 0 20 80");
  assert.ok(!_listWords({ frame: 150, input }).join(" ").includes("Total"));
  assert.equal(
    _listFigures({ frame: 150, input: SHADE_INPUTS.spread }),
    "50 40 90 10 50 40 90 110 50 40 90 210 50 40 90 310 = 360 + 640",
  );
});

test("a sum of decimal amounts has no digits that nobody wrote", () => {
  const input = SHADE_INPUTS.longNumbers;
  const figures = _listFigures({ frame: 150, input }).split(" ");
  assert.equal(9999.7 - (1234.1 + 1111.2), 7654.400000000001);
  assert.deepEqual(figures.slice(0, 4), [
    "1234.1",
    "1111.2",
    "2345.3",
    "7654.4",
  ]);
});

test("each site says how large it is from the start", () => {
  timingThemes.forEach((themeName) => {
    const words = _listWords({ frame: 12, themeName });
    const sizes = words.filter((label) => {
      return label === "100 m2";
    });
    assert.equal(sizes.length, 2, themeName);
    assert.ok(words.includes("One authored sun position"), themeName);
  });
});

test("a strip only grows from f48 to f94 and has no paint before", () => {
  (["default", "dense", "changed", "longNumbers"] as const).forEach((name) => {
    const input = SHADE_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const where = `${themeName} ${name}`;
      const measure = (frame: number) => {
        return _getStripWidths({ frame, input, themeName });
      };
      const frames = getQuarterFrames({ from: 48, to: 94 }).filter(
        (_frame, step) => {
          return themeName === "classic" || step % 12 === 0;
        },
      );
      const steps = [47.75, ...frames, 94, 95, 150].map(measure);
      steps.slice(1).forEach((widths, step) => {
        widths.forEach((width, index) => {
          assert.ok(width >= steps[step][index] - 1e-9, where);
        });
      });
      measure(150).forEach((width, index) => {
        assert.equal(steps[0][index], 0, where);
        assert.ok(measure(50)[index] < width, where);
        assert.ok(Math.abs(measure(94)[index] - width) < 1e-9, where);
      });
      const [before, first] = [47.75, 48].map((frame) => {
        const markup = drawShade({ frame, input, themeName });
        return getMarkedInk({ markup, name: "data-installation-id" }).length;
      });
      assert.equal(before, 0, where);
      assert.ok(first > 0, where);
    });
  });
});

test("the stage word and the installations come with f30", () => {
  const { copy, installations } = SHADE_INPUTS.default;
  const named = [
    copy.proposal,
    ...installations.map(({ label }) => {
      return label;
    }),
  ];
  timingThemes.forEach((themeName) => {
    const count = (frame: number) => {
      const words = _listWords({ frame, themeName });
      return named.map((text) => {
        return words.filter((label) => {
          return label === text;
        }).length;
      });
    };
    assert.deepEqual(count(29.75), [0, 0, 0], themeName);
    assert.deepEqual(count(30), [2, 1, 1], themeName);
    assert.deepEqual(count(150), [2, 1, 1], themeName);
  });
});

test("sites with an installation light up at f30 and are plain by f115", () => {
  timingThemes.forEach((themeName) => {
    const listLit = (frame: number) => {
      const input = SHADE_INPUTS.dense;
      const markup = drawShade({ frame, input, themeName });
      return [
        ...new Set(
          getMarkedInk({ markup, name: "data-site-light" }).map(({ data }) => {
            return data["data-site-light"];
          }),
        ),
      ];
    };
    assert.deepEqual(listLit(29.75), [], themeName);
    [30, 47, 70, 94].forEach((frame) => {
      assert.deepEqual(listLit(frame), ["0"], `${themeName} f${frame}`);
    });
    assert.deepEqual(listLit(115), [], themeName);
  });
});

test("the shade that was there never changes", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return drawShade({ frame, themeName }).match(
        /<rect[^>]*data-existing="\d"[^>]*>/g,
      )!;
    };
    assert.equal(read(0).length, 2);
    [14, 47, 60, 94, 116, 167].forEach((frame) => {
      assert.deepEqual(read(frame), read(0), `${themeName} f${frame}`);
    });
  });
});

test("only what is proposed is dashed", () => {
  shadeStage.paintThemes.forEach((themeName) => {
    [60, 116, 150, 167].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      ["changed", "concentrated"].forEach((name) => {
        const input = SHADE_INPUTS[name as "changed"];
        const markup = drawShade({ frame, input, themeName });
        assert.ok(!markup.includes("stroke-dasharray"), `${where} ${name}`);
      });
      const planned = drawShade({ frame, themeName });
      assert.ok(planned.includes("stroke-dasharray"), where);
    });
  });
});

test("an installation without area keeps its name and moves nothing", () => {
  const { zeroAdded, zeroFirst } = SHADE_INPUTS;
  timingThemes.forEach((themeName) => {
    [48, 70, 150].forEach((frame) => {
      const shot = { frame, input: zeroAdded, themeName };
      const markup = drawShade(shot);
      const strips = getMarkedInk({ markup, name: "data-installation-id" });
      assert.equal(strips.length, 0, `${themeName} f${frame}`);
      const words = _listWords(shot);
      zeroAdded.installations.forEach(({ label }) => {
        assert.ok(words.includes(label), `${themeName} f${frame}`);
      });
    });
    const markup = drawShade({ frame: 150, input: zeroFirst, themeName });
    const second = getMarkedInk({ markup, name: "data-footprint", value: 1 });
    assert.ok(Math.abs(second[0].left - 405) < 1e-9, themeName);
  });
});

test("the picture is settled from f116 to the loop fade", () => {
  SHADE_INPUT_NAMES.forEach((name) => {
    const input = SHADE_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawShade({ frame: 116, input, themeName });
      [120.5, 139.5, 150, 167].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        assert.equal(drawShade({ frame, input, themeName }), settled, where);
      });
    });
  });
});

test("a site that is all shade has nothing left, not a trace of rounding", () => {
  const input = SHADE_INPUTS.allShaded;
  assert.ok(30.1 - (10.2 + 19.9) > 0);
  assert.equal(30.1 + 0.3, 30.400000000000002);
  assert.equal(
    _listFigures({ frame: 150, input }),
    "10.2 19.9 30.1 0 0.1 0 0.1 0.2 = 30.2 + 0.2",
  );
  const words = _listWords({ frame: 150, input });
  assert.ok(words.includes("30.4 m2"));
});
