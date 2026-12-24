import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { PICKER_INPUTS, pickerStage } from "./pickerStage";
import type { Input } from "../GroupedValuePicker.schema";

const { draw, makeElement, timingThemes } = pickerStage;
type Shot = Parameters<typeof draw>[0];

/** The labels of a frame that can be seen. */
function _getLabels(shot: Shot): string[] {
  return getDrawnStockPaintFromMarkup(draw(shot)).texts.map(prop("label"));
}

/** How many copies each group has counted so far. */
function _getCounts(shot: Shot): Record<string, number> {
  const marks = [...draw(shot).matchAll(/data-frequency-token="([^"]*)"/g)];
  return marks.reduce<Record<string, number>>((counts, [, value]) => {
    return { ...counts, [value]: (counts[value] ?? 0) + 1 };
  }, {});
}

/** The box of every drawn copy, by the record's ID. */
function _getCopyBoxes(
  shot: Shot,
): Record<string, NonNullable<ReturnType<typeof getUnion>>> {
  const ink = getPaintedInkFromMarkup(draw(shot));
  return Object.fromEntries(
    shot.input.observations.flatMap(({ id }) => {
      const box = getUnion(
        ink.filter(({ data }) => {
          return data["data-picker-copy-body"] === id;
        }),
      );
      return box ? [[id, box]] : [];
    }),
  );
}

/** The copies that lie in the place they end up in, by the record's ID. */
function _getLanded(shot: Shot): string[] {
  const now = _getCopyBoxes(shot);
  const settled = _getCopyBoxes({ ...shot, frame: 130 });
  return Object.keys(settled).filter((id) => {
    return (
      now[id] &&
      Math.abs(now[id].left - settled[id].left) < 1e-6 &&
      Math.abs(now[id].top - settled[id].top) < 1e-6
    );
  });
}

/** The marks that stand beside no landed copy, each by its middle. */
function _getStrayMarks(shot: Shot): string[] {
  const boxes = _getCopyBoxes(shot);
  const landed = _getLanded(shot).map((id) => {
    return boxes[id];
  });
  return getPaintedInkFromMarkup(draw(shot))
    .filter(({ data }) => {
      return data["data-frequency-token"] !== undefined;
    })
    .filter((mark) => {
      return !landed.some((copy) => {
        const gap = mark.left - copy.right;
        const rise = mark.top + mark.bottom - copy.top - copy.bottom;
        return gap > -1 && gap < 30 && Math.abs(rise) < 1;
      });
    })
    .map(({ left, top, bottom }) => {
      return `${left},${(top + bottom) / 2}`;
    });
}

test("nothing shows before the opening and all of it stands by f33", () => {
  timingThemes.forEach((themeName) => {
    const input = PICKER_INPUTS.default;
    assert.deepEqual(_getLabels({ frame: 11.75, input, themeName }), []);
    assert.ok(_getLabels({ frame: 12, input, themeName }).length > 0);
    const markup = draw({ frame: 33, input, themeName });
    const faint = [...markup.matchAll(/ opacity="([^"]*)"/g)].filter(
      ([, opacity]) => {
        return Number(opacity) < 1;
      },
    );
    assert.equal(faint.length, 0, themeName);
    const labels = _getLabels({ frame: 33, input, themeName });
    ["Most to least frequent", "most-frequent", "Derived field"].forEach(
      (text) => {
        assert.ok(labels.includes(text), `${themeName}: ${text}`);
      },
    );
  });
});

test("only a record that the count leaves out says so, from f34", () => {
  const getNumPolicies = (shot: { frame: number; input: Input }): number => {
    return _getLabels(shot).filter((label) => {
      return label === "exclude-from-mode";
    }).length;
  };
  assert.equal(
    getNumPolicies({ frame: 33.75, input: PICKER_INPUTS.default }),
    1,
  );
  assert.equal(getNumPolicies({ frame: 34, input: PICKER_INPUTS.default }), 2);
  assert.equal(
    getNumPolicies({ frame: 150, input: PICKER_INPUTS.missingLeftOut }),
    3,
  );
  // A sum has no groups to be left out of.
  assert.equal(getNumPolicies({ frame: 150, input: PICKER_INPUTS.sum }), 1);
  assert.match(
    draw({ frame: 34, input: PICKER_INPUTS.default }),
    /data-left-out="d"/,
  );
  assert.doesNotMatch(
    draw({ frame: 150, input: PICKER_INPUTS.missingWins }),
    /data-left-out/,
  );
});

test("each group counts a copy on the frame it lands, the last one at f83", () => {
  const input = PICKER_INPUTS.default;
  assert.deepEqual(_getCounts({ frame: 83, input }), { 4: 2, 2: 1 });
  assert.doesNotMatch(draw({ frame: 150, input }), /data-picker-copy="d"/);
  timingThemes.forEach((themeName) => {
    assert.notDeepEqual(
      _getCounts({ frame: 82.75, input, themeName }),
      { 4: 2, 2: 1 },
      themeName,
    );
    (["default", "tie", "sixGroups"] as const).forEach((name) => {
      const shot = { input: PICKER_INPUTS[name], themeName };
      getQuarterFrames({ from: 70, to: 84 }).forEach((frame) => {
        const landed = _getLanded({ ...shot, frame });
        const counts = Object.values(_getCounts({ ...shot, frame }));
        const total = counts.reduce((sum, count) => {
          return sum + count;
        }, 0);
        assert.equal(total, landed.length, `${themeName} ${name} f${frame}`);
      });
    });
  });
});

test("each mark stands beside the copy it counts, whichever way that came", () => {
  timingThemes.forEach((themeName) => {
    (["default", "threeAndThree", "threeAndTwo", "sixAlike"] as const).forEach(
      (name) => {
        const shot = { input: PICKER_INPUTS[name], themeName };
        getQuarterFrames({ from: 73, to: 84 }).forEach((frame) => {
          assert.deepEqual(
            _getStrayMarks({ ...shot, frame }),
            [],
            `${themeName} ${name} f${frame}`,
          );
        });
      },
    );
  });
});

test("the copies of the default land one after the other in recorded order", () => {
  const input = PICKER_INPUTS.default;
  timingThemes.forEach((themeName) => {
    const order = getQuarterFrames({ from: 73, to: 83 }).reduce<string[]>(
      (seen, frame) => {
        const added = _getLanded({ input, themeName, frame }).filter((id) => {
          return !seen.includes(id);
        });
        assert.ok(added.length <= 1, `${themeName} f${frame}: ${added}`);
        return [...seen, ...added];
      },
      [],
    );
    assert.deepEqual(order, ["a", "b", "c"], themeName);
  });
});

test("the winner, its line and the value follow the last contact in turn", () => {
  timingThemes.forEach((themeName) => {
    (["default", "tie", "missingWins"] as const).forEach((name) => {
      const input = PICKER_INPUTS[name];
      const at = (frame: number) => {
        return draw({ frame, input, themeName });
      };
      assert.doesNotMatch(at(95.75), /data-winning-count/, themeName);
      assert.match(at(96), /data-winning-count="2"/, themeName);
      assert.doesNotMatch(at(100.75), /data-winner-line/, themeName);
      assert.match(at(101), /data-winner-line/, themeName);
      assert.doesNotMatch(at(110.75), /data-exact-result/, themeName);
      assert.match(at(111), /data-exact-result/, themeName);
      assert.match(at(111), /data-winner-line="1"/, themeName);
      const settled = at(120);
      [135.5, 150, 167].forEach((frame) => {
        assert.equal(at(frame), settled, `${themeName} ${name} f${frame}`);
      });
      assert.doesNotMatch(settled, /NaN|Infinity| opacity="0?\.\d+"/);
    });
  });
});

test("the value and how often it was recorded never read as one figure", () => {
  const input = PICKER_INPUTS.default;
  const words = ["Mode value", "Unit:", "items", "2 observations"];
  [12, 40, 60, 83].forEach((frame) => {
    const labels = _getLabels({ frame, input });
    words.forEach((word) => {
      assert.ok(!labels.includes(word), `f${frame}: ${word}`);
    });
  });
  [120, 150].forEach((frame) => {
    const { texts } = getDrawnStockPaintFromMarkup(draw({ frame, input }));
    const inField = texts.filter(({ left }) => {
      return left >= 645;
    });
    const getBaseline = (label: string) => {
      const text = inField.find((candidate) => {
        return candidate.label === label;
      });
      assert.ok(text, `f${frame}: ${label}`);
      return text.lines[0].baselineY!;
    };
    assert.ok(getBaseline("Mode value") < getBaseline("4"));
    assert.ok(getBaseline("4") < getBaseline("Unit:"));
    assert.equal(getBaseline("Unit:"), getBaseline("items"));
    // The count stands in the winning group, not in the field.
    const count = texts.find(({ label }) => {
      return label === "2 observations";
    });
    assert.ok(count && count.right < 224);
  });
});

test("a tie shows every leading group first and then the rule's choice", () => {
  const input = PICKER_INPUTS.tie;
  const getFramed = (frame: number) => {
    const framed = draw({ frame, input }).matchAll(
      /data-framed-group="([^"]*)"/g,
    );
    return [...framed].map(([, value]) => {
      return value;
    });
  };
  assert.deepEqual(getFramed(84.75), []);
  assert.deepEqual(getFramed(85), ["-2", "4", "null"]);
  assert.deepEqual(getFramed(96), ["-2"]);
  assert.deepEqual(getFramed(150), ["-2"]);
  assert.ok(!_getLabels({ frame: 84.75, input }).includes("-2 < 4"));
  assert.ok(_getLabels({ frame: 93, input }).includes("-2 < 4"));
  assert.ok(
    !_getLabels({ frame: 150, input: PICKER_INPUTS.default }).some((label) => {
      return label.includes("<");
    }),
  );
});

test("missing wins as a group only when the count includes it", () => {
  const wins = PICKER_INPUTS.missingWins;
  assert.deepEqual(_getCounts({ frame: 83, input: wins }), { null: 2, 0: 1 });
  const field = getDrawnStockPaintFromMarkup(
    draw({ frame: 150, input: wins }),
  ).texts.filter(({ left }) => {
    return left >= 645;
  });
  assert.deepEqual(field.map(prop("label")), [
    "Derived field",
    "Mode value",
    "Missing",
  ]);
  const out = PICKER_INPUTS.missingLeftOut;
  assert.deepEqual(_getCounts({ frame: 83, input: out }), { 0: 1 });
  assert.match(draw({ frame: 150, input: out }), /data-exact-result="0"/);
});

test("without its calculation a count keeps the field and nothing else", () => {
  const { default: input, withoutCalculation } = PICKER_INPUTS;
  const getField = (shown: Input) => {
    return draw({ frame: 150, input: shown }).match(
      /<g data-exact-result.*?<\/g>/,
    )?.[0];
  };
  assert.ok(getField(input));
  assert.equal(getField(withoutCalculation), getField(input));
  [20, 60, 83, 150].forEach((frame) => {
    const markup = draw({ frame, input: withoutCalculation });
    assert.doesNotMatch(
      markup,
      /data-(calculation-rule|picker-copy|mode-group|mode-bay|frequency-token|winner-line)/,
    );
    const labels = _getLabels({ frame, input: withoutCalculation });
    assert.ok(!labels.includes("Most to least frequent"));
    // No arrow leads anywhere either.
    const paths = getPaintedInkFromMarkup(markup).filter(({ top }) => {
      return top > 293 && top < 330;
    });
    assert.deepEqual(paths, []);
  });
  const report = getStockRequestTextFitReport({
    request: {
      preset: "grouped-value-picker",
      input: withoutCalculation,
      schemaVersion: 1,
    },
    theme: { themeId: "classic", documents: [], patches: [] },
  });
  assert.equal(report.ok, true);
  assert.doesNotMatch(JSON.stringify(report), /groups\.|copies\./);
});

test("the films' sum keeps its operands, formula and field", () => {
  const input = PICKER_INPUTS.sum;
  const { texts, rects } = getDrawnStockPaintFromMarkup(
    draw({ frame: 150, input }),
  );
  const getPlace = (label: string) => {
    const lines = texts
      .filter((text) => {
        return text.label === label;
      })
      .map(({ left, fontSize, lines: [{ baselineY }] }) => {
        return [left, baselineY, fontSize];
      });
    return lines[lines.length - 1];
  };
  assert.deepEqual(getPlace("2 + 4 + 4"), [60, 440, 12]);
  assert.deepEqual(getPlace("Derived field"), [660, 365, 14]);
  assert.deepEqual(getPlace("10"), [660, 422, 20]);
  assert.deepEqual(getPlace("kits"), [660, 495, 14]);
  assert.ok(
    rects.some(({ left, top, right, bottom }) => {
      return left === 645 && top === 340 && right === 912 && bottom === 535;
    }),
  );
  assert.equal(
    draw({ frame: 60, input }).match(/data-picker-copy="/g)?.length,
    3,
  );
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 34, 77, 83, 12, 101, 85, 33, 110, 57.25, 179, 0, 72];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: PICKER_INPUTS.tie });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
