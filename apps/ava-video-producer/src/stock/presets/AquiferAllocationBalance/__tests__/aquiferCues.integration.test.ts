import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  AQUIFER_INPUT_NAMES,
  AQUIFER_INPUTS,
  aquiferStage,
  drawAquifer,
  getLevel,
  getMarkedInk,
  listAmounts,
  type Shot,
} from "./aquiferStage";

const { timingThemes } = aquiferStage;
/** The inner sides of the tank wall. */
const WALL = { left: 300, right: 700 };
const FLOWS = ["recharge", "approved", "natural"] as const;

/** The height of an amount of storage in the usual tank. */
function _getHeight(storage: number): number {
  return (150 * storage) / 1400;
}

/** The painted head of a flow, or undefined while nothing flows. */
function _getTip(shot: Readonly<Shot & { flow: string }>): Box | undefined {
  const { flow, ...drawn } = shot;
  const markup = drawAquifer(drawn);
  return getUnion(getMarkedInk({ markup, name: "data-flow-tip", value: flow }));
}

test("each amount waits for the step that makes it true", () => {
  const steps = [
    { amounts: ["1000", "200"], frames: [0, 14, 27, 40, 44.75] },
    { amounts: ["1000", "150", "200", "50"], frames: [45, 51, 59.75] },
    { amounts: ["+120", "1000", "150", "200", "50"], frames: [60, 75, 93.75] },
    {
      amounts: ["+120", "-150", "-30", "1000", "150", "200", "50"],
      frames: [94, 111.75],
    },
    {
      amounts: ["+120", "-150", "-30", "1000", "150", "200", "50", "940"],
      frames: [112, 113, 150, 167],
    },
  ];
  timingThemes.forEach((themeName) => {
    steps.forEach(({ amounts, frames }) => {
      frames.forEach((frame) => {
        assert.deepEqual(
          listAmounts({ frame, themeName }),
          amounts,
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("every amount and the refused share are whole on the frame they come", () => {
  timingThemes.forEach((themeName) => {
    [45, 60, 94, 112].forEach((frame) => {
      const markup = drawAquifer({ frame, themeName });
      const where = `${themeName} f${frame}`;
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
      const refused = getMarkedInk({ markup, name: "data-unallocated" });
      assert.ok(refused.length > 0, where);
      refused.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, `${where} refused share ${opacity}`);
      });
    });
  });
});

test("the place for the end value is open until the value stands in it", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      const markup = drawAquifer({ frame, themeName });
      return getMarkedInk({ markup, name: "data-final-slot" }).length > 0;
    };
    assert.deepEqual([14, 111.75, 112, 150].map(read), [
      true,
      true,
      false,
      false,
    ]);
  });
});

test("the level is 1000 to f60, 1120 at f75 and 940 at f112", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return getLevel({ frame, themeName });
    };
    const levels = [
      { storage: 1000, frames: [0, 14, 36, 55, 59, 60] },
      { storage: 1120, frames: [75, 76] },
      { storage: 940, frames: [112, 130, 167] },
    ];
    levels.forEach(({ storage, frames }) => {
      frames.forEach((frame) => {
        const difference = read(frame) - _getHeight(storage);
        assert.ok(Math.abs(difference) < 1e-9, `${themeName} f${frame}`);
      });
    });
    const rise = getQuarterFrames({ from: 60, to: 75 }).map(read);
    const fall = getQuarterFrames({ from: 76, to: 112 }).map(read);
    rise.slice(1).forEach((level, step) => {
      assert.ok(level >= rise[step], `${themeName} rises`);
    });
    fall.slice(1).forEach((level, step) => {
      assert.ok(level <= fall[step], `${themeName} falls`);
    });
    if (themeName !== "zero-tempo-and-stagger") {
      assert.ok(rise[4] > rise[0], `${themeName} answers the contact`);
    }
  });
});

test("less approved water ends above the start, more below it", () => {
  const read = (input: (typeof AQUIFER_INPUTS)["default"]) => {
    return getLevel({ frame: 112, input }) - getLevel({ frame: 14, input });
  };
  const { default: usual, lowerApproval, changed } = AQUIFER_INPUTS;
  assert.ok(Math.abs(read(usual) + 6.428571) < 1e-3);
  assert.ok(Math.abs(read(lowerApproval) - 4.285714) < 1e-3);
  assert.equal(getLevel({ frame: 75, input: changed }), 150);
  assert.equal(getLevel({ frame: 112, input: changed }), 75);
  assert.ok(listAmounts({ frame: 112, input: lowerApproval }).includes("1040"));
});

test("a slower theme sets the knob more slowly, and still by f45", () => {
  const isSame = (frame: number) => {
    return (
      drawAquifer({ frame, themeName: "slow-tempo" }) === drawAquifer({ frame })
    );
  };
  assert.ok(!isSame(40), "the knob is not as far");
  assert.ok(isSame(45), "both are done");
});

test("the inflow touches the wall on f60 and not before", () => {
  timingThemes.forEach((themeName) => {
    const flow = "recharge";
    assert.equal(_getTip({ frame: 51.75, themeName, flow }), undefined);
    assert.ok(_getTip({ frame: 53, themeName, flow }), `${themeName} f53`);
    getQuarterFrames({ from: 53, to: 59.75 }).forEach((frame) => {
      const { right } = _getTip({ frame, themeName, flow })!;
      assert.ok(right < WALL.left, `${themeName} f${frame} ${right}`);
      const level = getLevel({ frame, themeName });
      assert.ok(Math.abs(level - _getHeight(1000)) < 1e-9);
    });
    [60, 75, 150].forEach((frame) => {
      const { right } = _getTip({ frame, themeName, flow })!;
      assert.ok(Math.abs(right - WALL.left) < 1, `${themeName} f${frame}`);
    });
  });
});

test("both outflows leave the tank wall at f76 and only go outward", () => {
  timingThemes.forEach((themeName) => {
    (["approved", "natural"] as const).forEach((flow) => {
      const where = `${themeName} ${flow}`;
      const read = (frame: number) => {
        return _getTip({ frame, themeName, flow });
      };
      assert.equal(read(75.75), undefined, where);
      const tips = getQuarterFrames({ from: 77, to: 94 }).map(read);
      tips.forEach((tip, step) => {
        assert.ok(tip && tip.left >= WALL.right - 1, where);
        assert.ok(step === 0 || tip.right >= tips[step - 1]!.right, where);
      });
      assert.ok(Math.abs(read(94)!.right - 850) < 1, where);
      assert.deepEqual(read(94), read(150), where);
    });
  });
});

test("refused water never moves, and no flow of zero does", () => {
  const frames = Array.from({ length: 180 }, (_, frame) => {
    return frame;
  });
  const { lowerApproval, zeroApproval, minimum } = AQUIFER_INPUTS;
  frames.forEach((frame) => {
    [zeroApproval, minimum].forEach((input) => {
      const markup = drawAquifer({ frame, input });
      assert.equal(getMarkedInk({ markup, name: "data-flow-tip" }).length, 0);
      assert.equal(getMarkedInk({ markup, name: "data-flow" }).length, 0);
      assert.equal(getLevel({ frame, input }), 0);
    });
    const markup = drawAquifer({ frame, input: lowerApproval });
    const moving = new Set(
      getMarkedInk({ markup, name: "data-flow" }).map(({ data }) => {
        return data["data-flow"];
      }),
    );
    assert.ok(
      [...moving].every((flow) => {
        return (FLOWS as readonly string[]).includes(flow);
      }),
    );
  });
  const markup = drawAquifer({ frame: 150, input: zeroApproval });
  FLOWS.forEach((value) => {
    const guide = getMarkedInk({ markup, name: "data-flow-guide", value });
    assert.ok(guide.length > 0, "a flow of zero keeps its quiet guide");
  });
});

test("the hand sets the knob to the approved share by f45 and stays", () => {
  const read = ({ markup, mark }: { markup: string; mark: string }) => {
    return getUnion(getMarkedInk({ markup, name: mark }));
  };
  const center = (box: Box | undefined) => {
    return { x: (box!.left + box!.right) / 2, y: (box!.top + box!.bottom) / 2 };
  };
  [0, 0.25, 0.75, 1].forEach((share) => {
    const { default: usual } = AQUIFER_INPUTS;
    const input = {
      ...usual,
      flows: { ...usual.flows, approvedWithdrawalM3: 200 * share },
    };
    timingThemes.forEach((themeName) => {
      const draw = (frame: number) => {
        const markup = drawAquifer({ frame, input, themeName });
        const [knob, hand, column] = [
          "data-approval-knob",
          "data-planner-hand",
          "data-request-column",
        ].map((mark) => {
          return read({ markup, mark });
        });
        return { knob: center(knob), hand: center(hand), column: column! };
      };
      const start = draw(27);
      assert.deepEqual(draw(28), start, `${themeName} waits for f28`);
      getQuarterFrames({ from: 36, to: 51 }).forEach((frame) => {
        const { knob, hand } = draw(frame);
        assert.ok(Math.hypot(knob.x - hand.x, knob.y - hand.y) < 1e-6);
      });
      const { knob, column } = draw(45);
      const [top, bottom] = [column.top, column.bottom];
      const reached = (bottom - knob.y) / (bottom - top);
      assert.ok(Math.abs(reached - share) < 0.03, `${themeName} ${share}`);
      assert.deepEqual(draw(150).knob, knob);
    });
  });
});

test("requested, approved and refused stand together before anything flows", () => {
  const { copy } = AQUIFER_INPUTS.default;
  const markup = drawAquifer({ frame: 51 });
  const words = getWordsFromMarkup(markup).filter(({ top }) => {
    return top > 410 && top < 570;
  });
  const labels = words.map(prop("label"));
  [copy.requested, copy.approved, copy.unallocated, "200", "150", "50"].forEach(
    (label) => {
      assert.ok(labels.includes(label), label);
    },
  );
});

test("the picture is settled from f112 to the loop fade", () => {
  AQUIFER_INPUT_NAMES.forEach((name) => {
    const input = AQUIFER_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawAquifer({ frame: 112, input, themeName });
      [113, 124, 130.5, 150, 167].forEach((frame) => {
        const drawn = drawAquifer({ frame, input, themeName });
        assert.equal(drawn, settled, `${themeName} ${name} f${frame}`);
      });
    });
  });
});
