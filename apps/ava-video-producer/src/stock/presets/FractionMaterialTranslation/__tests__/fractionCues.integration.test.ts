import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawFraction,
  FRACTION_INPUT_NAMES,
  FRACTION_INPUTS,
  fractionStage,
  getInputWithFraction,
  getMarkedInk,
  listCounters,
  listTexts,
  type Shot,
} from "./fractionStage";

const { timingThemes } = fractionStage;
const { default: usual, changed, notationOff, threeOfEight } = FRACTION_INPUTS;

/** How many parts of a material are chosen, and how many there are. */
function _countParts({
  markup,
  owner,
}: Readonly<{ markup: string; owner: string }>): {
  chosen: number;
  all: number;
} {
  const parts = Array.from(
    markup.matchAll(
      new RegExp(
        `data-piece-owner="${owner}" data-selected="(true|false)"`,
        "g",
      ),
    ),
    ([, isChosen]) => {
      return isChosen === "true";
    },
  );
  return { chosen: parts.filter(Boolean).length, all: parts.length };
}

/** Where the desk of each material stands. */
function _listDesks(shot: Readonly<Shot>): Array<{ x: number; y: number }> {
  return Array.from(
    drawFraction(shot).matchAll(
      /data-work-surface="[^"]*" transform="translate\(([-.\de]+) ([-.\de]+)\)"/g,
    ),
    ([, x, y]) => {
      return { x: Number(x), y: Number(y) };
    },
  );
}

/** The size of the fills of a material, as a share of full ones. */
function _getFilledShare({
  owner,
  ...shot
}: Readonly<Shot & { owner: string }>): number {
  const getArea = (frame: number): number => {
    return getMarkedInk({
      markup: drawFraction({ ...shot, frame }),
      name: "data-part-fill",
      value: owner,
    }).reduce((area, { left, right, top, bottom }) => {
      return area + (right - left) * (bottom - top);
    }, 0);
  };
  return getArea(shot.frame) / getArea(85);
}

test("each answer waits for the last chosen part", () => {
  timingThemes.forEach((themeName) => {
    [0, 14, 29, 41, 57, 70, 84.75].forEach((frame) => {
      const texts = listTexts({ frame, themeName });
      assert.equal(
        texts.filter((text) => {
          return text === "1 / 2";
        }).length,
        1,
        `${themeName} f${frame} shows the lesson's fraction only`,
      );
    });
    [85, 97, 110, 150].forEach((frame) => {
      const texts = listTexts({ frame, themeName });
      assert.equal(
        texts.filter((text) => {
          return text === "1 / 2";
        }).length,
        4,
        `${themeName} f${frame} shows an answer under each material`,
      );
    });
  });
});

test("answers and marks are whole on the frame they come", () => {
  timingThemes.forEach((themeName) => {
    [85, 110].forEach((frame) => {
      const markup = drawFraction({ frame, themeName });
      const where = `${themeName} f${frame}`;
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
      const marks = getMarkedInk({ markup, name: "data-part-mark" });
      assert.equal(marks.length, frame < 110 ? 0 : 3, where);
      marks.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, `${where} mark ${opacity}`);
      });
    });
  });
});

test("the materials have no parts before f30 and all of them at f57", () => {
  timingThemes.forEach((themeName) => {
    [usual, changed].forEach((input) => {
      const { denominator } = input.fraction;
      const read = (frame: number) => {
        const markup = drawFraction({ frame, input, themeName });
        return ["paper", "board"].map((value) => {
          return getMarkedInk({ markup, name: "data-part-line", value });
        });
      };
      [0, 14, 29.75].forEach((frame) => {
        read(frame).forEach((lines) => {
          assert.equal(lines.length, 0, `${themeName} f${frame}`);
        });
      });
      read(57).forEach((lines) => {
        assert.equal(lines.length, denominator - 1, `${themeName} f57`);
        lines.forEach(({ left, right, top, bottom }, index) => {
          const x = -96 + ((index + 1) * 192) / denominator;
          const desk = (left + right) / 2 - x;
          assert.ok(bottom - top >= 48 - 1e-6, `${themeName} full height`);
          const first = lines[0];
          const firstX = -96 + 192 / denominator;
          const firstDesk = (first.left + first.right) / 2 - firstX;
          assert.ok(Math.abs(desk - firstDesk) < 1, `${themeName} even parts`);
        });
      });
    });
  });
});

test("the counters lie loose until f30 and in an even row from f57", () => {
  timingThemes.forEach((themeName) => {
    const input = getInputWithFraction({ numerator: 5, denominator: 8 });
    const read = (frame: number) => {
      return listCounters({ frame, input, themeName }).map(
        ({ left, right, top, bottom }) => {
          return { x: (left + right) / 2, y: (top + bottom) / 2 };
        },
      );
    };
    const loose = read(0);
    assert.equal(loose.length, 8);
    assert.deepEqual(read(29.75), loose, `${themeName} at rest`);
    assert.ok(
      new Set(
        loose.map(({ y }) => {
          return Math.round(y);
        }),
      ).size > 1,
      `${themeName} not in a row yet`,
    );
    const row = read(57);
    row.forEach(({ x, y }, index) => {
      assert.ok(Math.abs(y - row[0].y) < 1, `${themeName} in a row`);
      assert.ok(
        Math.abs(x - row[0].x - index * 24) < 1,
        `${themeName} evenly apart`,
      );
    });
    assert.deepEqual(read(85), row, `${themeName} stays`);
  });
});

test("no part is chosen at f57 and every chosen one is full at f85", () => {
  timingThemes.forEach((themeName) => {
    [usual, threeOfEight, changed].forEach((input) => {
      const { denominator: all, numerator } = input.fraction;
      [
        { frame: 0, chosen: 0 },
        { frame: 57, chosen: 0 },
        { frame: 58, chosen: 0 },
        { frame: 85, chosen: numerator },
        { frame: 150, chosen: numerator },
      ].forEach(({ frame, chosen }) => {
        const markup = drawFraction({ frame, input, themeName });
        const fills = getMarkedInk({ markup, name: "data-part-fill" });
        const numMaterials = input.representations.length;
        assert.equal(fills.length, chosen * numMaterials);
        input.representations.forEach(({ id }) => {
          assert.deepEqual(
            _countParts({ markup, owner: id }),
            { chosen, all },
            `${themeName} f${frame} ${id}`,
          );
        });
      });
    });
  });
});

test("the materials fill the same part at the same time", () => {
  const input = threeOfEight;
  const shares = getQuarterFrames({ from: 58, to: 85 }).map((frame) => {
    const markup = drawFraction({ frame, input });
    const counts = input.representations.map(({ id }) => {
      return _countParts({ markup, owner: id }).chosen;
    });
    assert.equal(new Set(counts).size, 1, `f${frame}`);
    return counts[0];
  });
  shares.slice(1).forEach((share, index) => {
    assert.ok(share >= shares[index], "a chosen part stays chosen");
  });
  assert.deepEqual([...new Set(shares)], [0, 1, 2, 3]);
  ["paper", "board"].forEach((owner) => {
    const half = _getFilledShare({ frame: 71.5, owner });
    assert.ok(half > 0.3 && half < 0.7, `${owner} ${half}`);
  });
});

test("the finished pieces move from f86 to f109 as they are", () => {
  timingThemes.forEach((themeName) => {
    const start = _listDesks({ frame: 0, themeName });
    [57, 85, 86].forEach((frame) => {
      assert.deepEqual(_listDesks({ frame, themeName }), start, themeName);
    });
    const together = _listDesks({ frame: 109, themeName });
    assert.notDeepEqual(together, start);
    [110, 130, 150].forEach((frame) => {
      assert.deepEqual(_listDesks({ frame, themeName }), together, themeName);
    });
    const read = (frame: number) => {
      const markup = drawFraction({ frame, themeName });
      const [desk] = _listDesks({ frame, themeName });
      return ["data-piece-owner", "data-part-fill", "data-part-line"].flatMap(
        (name) => {
          return getMarkedInk({ markup, name, value: "paper" }).map((box) => {
            return [box.left - desk.x, box.top - desk.y].map((place) => {
              return Math.round(place * 1e6) / 1e6;
            });
          });
        },
      );
    };
    const finished = read(85);
    [92, 97.25, 105, 109].forEach((frame) => {
      assert.deepEqual(read(frame), finished, `${themeName} f${frame}`);
    });
  });
});

test("separate desks stay where they are", () => {
  const start = _listDesks({ frame: 0, input: changed });
  getQuarterFrames({ from: 84, to: 112 }).forEach((frame) => {
    assert.deepEqual(_listDesks({ frame, input: changed }), start);
  });
});

test("marks come when everything lies still, under the chosen parts", () => {
  timingThemes.forEach((themeName) => {
    [usual, threeOfEight, changed].forEach((input) => {
      [0, 57, 85, 86, 97, 109, 109.75].forEach((frame) => {
        const markup = drawFraction({ frame, input, themeName });
        const marks = getMarkedInk({ markup, name: "data-part-mark" });
        assert.equal(marks.length, 0, `${themeName} f${frame}`);
      });
      [110, 126, 150, 167].forEach((frame) => {
        const markup = drawFraction({ frame, input, themeName });
        input.representations.forEach(({ id: value }) => {
          const where = `${themeName} f${frame} ${value}`;
          const [marks, fills] = ["data-part-mark", "data-part-fill"].map(
            (name) => {
              return getMarkedInk({ markup, name, value });
            },
          );
          assert.equal(marks.length, input.fraction.numerator, where);
          marks.forEach((mark, index) => {
            const [center, part] = [mark, fills[index]].map((box) => {
              return (box.left + box.right) / 2;
            });
            assert.ok(Math.abs(center - part) <= 2, where);
            assert.ok(mark.top > fills[index].bottom, where);
          });
        });
      });
    });
  });
});

test("no number is left without the notation, and nothing else changes", () => {
  [14, 57, 85, 97, 150].forEach((frame) => {
    const texts = listTexts({ frame, input: notationOff });
    assert.ok(
      texts.every((text) => {
        return !/\d/.test(text);
      }),
      `f${frame}`,
    );
    const [shown, hidden] = [usual, notationOff].map((input) => {
      return [
        "data-piece-owner",
        "data-part-line",
        "data-part-fill",
        "data-part-mark",
      ].map((name) => {
        return getMarkedInk({ markup: drawFraction({ frame, input }), name });
      });
    });
    assert.deepEqual(hidden, shown, `f${frame}`);
  });
});

test("each hand is on its first part from f30 to f85", () => {
  timingThemes.forEach((themeName) => {
    [usual, threeOfEight].forEach((input) => {
      getQuarterFrames({ from: 30, to: 85 })
        .filter((_frame, step) => {
          return step % 10 === 0;
        })
        .forEach((frame) => {
          const markup = drawFraction({ frame, input, themeName });
          input.representations.forEach(({ id }) => {
            const arm = markup.match(
              new RegExp(`data-material-hand="${id}".*? d="([^"]+)"`, "s"),
            )!;
            const [x, y] = arm[1]
              .match(/-?\d+(?:\.\d+)?/g)!
              .map(Number)
              .slice(-2);
            const [part] = getMarkedInk({
              markup,
              name: "data-piece-owner",
              value: id,
            });
            const where = `${themeName} f${frame} ${id}`;
            assert.ok(x > part.left && x < part.right, where);
            assert.ok(y > part.top - 8 && y < part.top + 10, where);
          });
        });
    });
  });
});

test("at a slower tempo the hands let go longer, and are still gone by f109", () => {
  const isSame = (frame: number) => {
    return (
      drawFraction({ frame, themeName: "slow-tempo" }) ===
      drawFraction({ frame })
    );
  };
  assert.ok(!isSame(89), "the hands are not as far");
  assert.ok(isSame(109), "both are done");
});

test("the picture is settled from f110 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    FRACTION_INPUT_NAMES.forEach((name) => {
      const input = FRACTION_INPUTS[name];
      const read = (frame: number) => {
        return drawFraction({ frame, input, themeName });
      };
      [110, 111, 122].forEach((frame) => {
        assert.equal(read(frame), read(150), `${themeName} ${name} f${frame}`);
      });
      assert.ok(
        getUnion(
          getMarkedInk({
            markup: read(150),
            name: "data-part-mark",
          }),
        ),
      );
    });
  });
});
