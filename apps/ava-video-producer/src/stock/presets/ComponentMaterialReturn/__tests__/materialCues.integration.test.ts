import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  drawMaterial,
  getMarkedBox,
  getMarkedInk,
  listParts,
  listTexts,
  MATERIAL_INPUTS,
  slowStage,
  materialStage,
} from "./materialStage";
import type { Input } from "../ComponentMaterialReturn.schema";
import type { Shot } from "./materialStage";

const { timingThemes } = materialStage;
const {
  default: usual,
  allRepaired,
  allResidue,
  changed,
  minimum,
} = MATERIAL_INPUTS;
/** An opacity from which a word or a mark counts as fully readable. */
const READABLE = 0.9;

/** How strongly a frame paints one text, 0 where it is not painted. */
function _getTextOpacity({
  text,
  ...shot
}: Readonly<Shot & Readonly<{ text: string }>>): number {
  const drawn = getDrawnStockPaintFromMarkup(drawMaterial(shot)).texts.find(
    ({ label }) => {
      return label === text;
    },
  );
  return drawn ? (drawn.lines[0].opacity ?? 1) : 0;
}

/** How strongly a frame paints a mark, 0 where it is not painted. */
function _getMarkOpacity({
  name,
  ...shot
}: Readonly<Shot & Readonly<{ name: string }>>): number {
  const ink = getMarkedInk({
    ink: getPaintedInkFromMarkup(drawMaterial(shot)),
    name,
  });
  return Math.max(
    0,
    ...ink.map(({ opacity }) => {
      return opacity;
    }),
  );
}

/** The total a zone shows in a frame, or undefined before it has one. */
function _getTotalFromMarkup({
  markup,
  zone,
}: Readonly<{ markup: string; zone: string }>): string | undefined {
  return markup.match(
    new RegExp(`data-mass-total="${zone}"[^>]*>.*?aria-label="([^"]*)"`),
  )?.[1];
}

/** The total a zone shows on a frame, or undefined before it has one. */
function _getTotal({
  zone,
  ...shot
}: Readonly<Shot & Readonly<{ zone: string }>>): string | undefined {
  return _getTotalFromMarkup({ markup: drawMaterial(shot), zone });
}

test("the opening has the closed device, both inputs and all zones", () => {
  [12, 14].forEach((frame) => {
    const texts = listTexts({ frame });
    Object.entries(usual.copy).forEach(([name, text]) => {
      assert.ok(name === "unit" || texts.includes(text), `f${frame} ${text}`);
    });
    ["10 kg", "2 kg"].forEach((text) => {
      assert.ok(texts.includes(text), `f${frame} ${text}`);
    });
    assert.equal(_getMarkOpacity({ frame, name: "data-returned-lid" }), 1);
  });
});

test("the lid is gone by f30, before the hand reaches for a part", () => {
  timingThemes.forEach((themeName) => {
    [30, 31, 90, 150].forEach((frame) => {
      const shot = { frame, themeName, name: "data-returned-lid" };
      assert.equal(_getMarkOpacity(shot), 0, `${themeName} f${frame}`);
    });
  });
});

test("the lid takes the time that the theme's tempo gives it", () => {
  const read = (shot: Readonly<Shot>): number => {
    return _getMarkOpacity({ ...shot, name: "data-returned-lid" });
  };
  [18, 21, 23].forEach((frame) => {
    const slow = read({ frame, themeName: "slow-tempo" });
    assert.ok(slow > read({ frame }), `f${frame}`);
  });
  assert.equal(read({ frame: 24, themeName: "slow-tempo" }), 0);
});

test("the lid is gone at f24 however slow the theme's departures are", () => {
  const draw = (frame: number): string => {
    return slowStage.draw({ frame, input: usual, themeName: "slow-fades" });
  };
  assert.match(draw(23.75), /data-returned-lid/);
  assert.doesNotMatch(draw(24), /data-returned-lid/);
});

test("the lid never touches a part it lies over", () => {
  Array.from({ length: 121 }, (_, index) => {
    return index / 4;
  }).forEach((frame) => {
    ["classic", "thickest-lines", "wildest-lines"].forEach((themeName) => {
      [usual, allRepaired].forEach((input) => {
        const markup = drawMaterial({ frame, input, themeName });
        const lid = getMarkedBox({ markup, name: "data-returned-lid" });
        listParts(markup).forEach((part) => {
          assert.ok(!lid || lid.bottom <= part.top, `${themeName} f${frame}`);
        });
      });
    });
  });
});

test("the cradle comes with the first part for repair, and not before", () => {
  timingThemes.forEach((themeName) => {
    const read = (shot: Readonly<{ frame: number; input: Input }>): number => {
      return _getMarkOpacity({
        ...shot,
        themeName,
        name: "data-repair-cradle",
      });
    };
    [0, 24, 31, 44.75].forEach((frame) => {
      assert.equal(read({ frame, input: usual }), 0, `${themeName} f${frame}`);
    });
    assert.ok(read({ frame: 45, input: usual }) > 0, themeName);
    [50, 52, 116].forEach((frame) => {
      const opacity = read({ frame, input: usual });
      assert.ok(opacity >= READABLE, `${themeName} f${frame} ${opacity}`);
    });
    assert.ok(read({ frame: 34.5, input: allRepaired }) >= READABLE, themeName);
  });
});

test("without a part for repair there is no cradle", () => {
  [allResidue, minimum].forEach((input) => {
    [31, 60, 90, 150].forEach((frame) => {
      const shot = { frame, input, name: "data-repair-cradle" };
      assert.equal(_getMarkOpacity(shot), 0, `f${frame}`);
    });
  });
});

test("each zone counts a part from its own contact on", () => {
  const list = (frame: number): Array<string | undefined> => {
    return ["assembled", "recycle", "residue"].map((zone) => {
      return _getTotal({ frame, zone });
    });
  };
  assert.deepEqual(list(31), [undefined, undefined, undefined]);
  assert.deepEqual(list(44), ["4 kg", undefined, undefined]);
  assert.deepEqual(list(55.25), ["4 kg", undefined, undefined]);
  assert.deepEqual(list(56), ["6 kg", undefined, undefined]);
  assert.deepEqual(list(71), ["6 kg", "3 kg", undefined]);
  assert.deepEqual(list(84), ["6 kg", "3 kg", "1 kg"]);
  assert.deepEqual(list(97.75), ["6 kg", "3 kg", "1 kg"]);
  assert.deepEqual(list(98), ["8 kg", "3 kg", "1 kg"]);
});

test("no zone counts a part before that part lies in it", () => {
  [usual, allRepaired, changed, allResidue].forEach((input) => {
    const settled = listParts(drawMaterial({ frame: 150, input }));
    const getNumLanded = (markup: string): number => {
      return listParts(markup).filter((part) => {
        const target = settled[part.index];
        return (
          Math.hypot(part.left - target.left, part.top - target.top) < 0.01
        );
      }).length;
    };
    const items = [...input.parts, ...input.replacementInputs];
    Array.from({ length: 320 }, (_, index) => {
      return 30 + index / 4;
    })
      .filter((frame) => {
        return frame < 109;
      })
      .forEach((frame) => {
        const markup = drawMaterial({ frame, input });
        const counted = ["assembled", "recycle", "residue"].reduce(
          (sum, zone) => {
            return (
              sum +
              Number.parseFloat(_getTotalFromMarkup({ markup, zone }) ?? "0")
            );
          },
          0,
        );
        const landed = items
          .slice(0, getNumLanded(markup))
          .reduce((sum, { massKg }) => {
            return sum + massKg;
          }, 0);
        assert.equal(counted, landed, `f${frame}`);
      });
  });
});

test("the shell and the equation wait until f109 and stand by f116", () => {
  timingThemes.forEach((themeName) => {
    const text = "10 + 2 = 8 + 3 + 1 kg";
    [24, 98, 105.75, 108, 108.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const shell = { frame, themeName, name: "data-output-shell" };
      assert.equal(_getMarkOpacity(shell), 0, where);
      assert.ok(!listTexts({ frame, themeName }).includes(text), where);
    });
    assert.ok(
      _getMarkOpacity({ frame: 109, themeName, name: "data-output-shell" }) > 0,
      themeName,
    );
    assert.ok(_getTextOpacity({ frame: 109, themeName, text }) > 0, themeName);
    [116, 150].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const shell = { frame, themeName, name: "data-output-shell" };
      assert.ok(_getMarkOpacity(shell) >= READABLE, where);
      assert.ok(_getTextOpacity({ frame, themeName, text }) >= READABLE, where);
    });
  });
});

test("totals, shell and equation are complete in time in a slow theme", () => {
  const draw = (frame: number): string => {
    return slowStage.draw({ frame, input: usual, themeName: "slow-fades" });
  };
  const getOpacities = (frame: number): number[] => {
    const markup = draw(frame);
    return [...markup.matchAll(/<g data-[^>]* opacity="([^"]*)"/g)].map(
      ([, opacity]) => {
        return Number(opacity);
      },
    );
  };
  [46.5, 62, 74, 87, 104, 116].forEach((frame) => {
    const opacities = getOpacities(frame);
    assert.ok(opacities.length > 0);
    opacities.forEach((opacity) => {
      assert.ok(opacity >= READABLE, `f${frame} ${opacity}`);
    });
  });
  assert.ok(Math.min(...getOpacities(41)) < READABLE, "the fades are slow");
  assert.equal(draw(116), draw(150));
});

test("the parts in each zone add up to its mass at f116 and f150", () => {
  const expected = [
    { input: usual, output: ["1", "2", "5"], totals: ["8 kg", "3 kg", "1 kg"] },
    { input: changed, output: ["2"], totals: ["2 kg", "3 kg", "5 kg"] },
    {
      input: allResidue,
      output: [],
      totals: ["0", "0", "16.5"].map((mass) => {
        return `${mass} ${allResidue.copy.unit}`;
      }),
    },
  ];
  expected.forEach(({ input, output, totals }) => {
    [116, 150].forEach((frame) => {
      const markup = drawMaterial({ frame, input });
      const shell = getMarkedBox({ markup, name: "data-output-shell" });
      const inside = listParts(markup).filter((part) => {
        return shell !== undefined && isInside(part, shell);
      });
      assert.deepEqual(
        inside.map(({ index }) => {
          return String(index + 1);
        }),
        output,
      );
      ["assembled", "recycle", "residue"].forEach((zone, index) => {
        const total = _getTotal({ frame, input, zone });
        assert.equal(total, totals[index], zone);
      });
    });
  });
});

test("a device without any part has no shell, and its equation has a zero", () => {
  const input = { ...allResidue, showMassEquation: true };
  [109, 116, 150].forEach((frame) => {
    const shot = { frame, input, name: "data-output-shell" };
    assert.equal(_getMarkOpacity(shot), 0, `f${frame}`);
  });
  const equation = listTexts({ frame: 150, input }).find((text) => {
    return text.includes("=");
  });
  assert.equal(equation?.split(" kg")[0].startsWith("16.5 + 0 = 0 +"), true);
});

test("the shell is drawn around the parts, for both kinds of device", () => {
  (["appliance", "equipment-module"] as const).forEach((assemblyShape) => {
    [usual, changed, allRepaired].forEach((source) => {
      const input = { ...source, assemblyShape };
      const markup = drawMaterial({ frame: 150, input });
      const shell = getMarkedBox({ markup, name: "data-output-shell" })!;
      const inside = listParts(markup).filter((part) => {
        return isInside(part, shell);
      });
      const assembled = [
        ...input.parts.filter(({ route }) => {
          return route === "reuse" || route === "repair";
        }),
        ...input.replacementInputs,
      ];
      assert.deepEqual(
        inside.map(({ id }) => {
          return id;
        }),
        assembled.map(({ id }) => {
          return id;
        }),
      );
      const { left, right, top } = getUnion(inside)!;
      [left - shell.left, shell.right - right, top - shell.top].forEach(
        (margin) => {
          assert.ok(margin >= 3 && margin <= 14, `${assemblyShape} ${margin}`);
        },
      );
    });
  });
});

test("the hand stays 4 units clear of shell, parts and words from f109", () => {
  timingThemes
    .concat("thickest-lines", "wildest-lines", "inter-studio")
    .forEach((themeName) => {
      [usual, allRepaired, changed].forEach((input) => {
        const [parked, held] = [109, 150].map((frame) => {
          const markup = drawMaterial({ frame, input, themeName });
          const operator = getMarkedInk({
            ink: getPaintedInkFromMarkup(markup),
            name: "data-operator",
          });
          assert.ok(operator.length > 0, "no operator");
          const shell = getMarkedBox({ markup, name: "data-output-shell" });
          assert.ok(shell, "no shell");
          const { texts } = getDrawnStockPaintFromMarkup(markup);
          [shell, ...listParts(markup), ...texts].forEach((other) => {
            operator.forEach((piece) => {
              const distance = getDistance(piece, other);
              assert.ok(distance >= 4, `${themeName} f${frame} ${distance}`);
            });
          });
          return operator;
        });
        assert.deepEqual(parked, held, themeName);
      });
    });
});

test("nothing changes from f116 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    [usual, allRepaired].forEach((input) => {
      const settled = drawMaterial({ frame: 116, input, themeName });
      [117.25, 135, 150, 167].forEach((frame) => {
        assert.equal(
          drawMaterial({ frame, input, themeName }),
          settled,
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("masses of 0.01 and 100 are counted without rounding noise", () => {
  const input = MATERIAL_INPUTS.extremeMasses;
  const texts = listTexts({ frame: 150, input });
  ["134.343333333 kg", "102.01 kg", "33.3333333333 kg"].forEach((text) => {
    assert.ok(texts.includes(text), `${text} in ${texts.join(" | ")}`);
  });
});
