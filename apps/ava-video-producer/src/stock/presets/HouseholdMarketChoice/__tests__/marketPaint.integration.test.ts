import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { HouseholdMarketChoice } from "../HouseholdMarketChoice";
import { DEFAULT_INPUT, fixtures } from "../HouseholdMarketChoice.fixtures";
import { inputSchema } from "../HouseholdMarketChoice.schema";

const STAGE = makePresetStage({
  presetId: "household-market-choice",
  Preset: HouseholdMarketChoice,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "md", "xs"],
      textRoles: ["secondary", "value"],
    }),
    ...[0.125, 0.24, 0.4].map((letterSpacing) => {
      return makeClassicTheme({
        name: `wide-letters-${letterSpacing}`,
        semantic: {
          text: {
            graphic: {
              data: { letterSpacing },
              secondary: { letterSpacing },
              value: { letterSpacing },
            },
          },
        },
      });
    }),
    makeClassicTheme({
      name: "large-wide-type",
      semantic: {
        text: {
          graphic: {
            data: { size: "96px", letterSpacing: 0.4 },
            secondary: { size: "96px", letterSpacing: 0.4 },
            value: { size: "96px", letterSpacing: 0.4 },
          },
        },
      },
    }),
    makeClassicTheme({
      name: "light-and-clear",
      semantic: {
        color: {
          surface: "#eef2f5",
          textMuted: "#ffffff",
          accent: "#ffffff40",
          inactive: "#ffffff00",
        },
      },
    }),
    makeClassicTheme({
      name: "zero-tempo",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ],
});

STAGE.themeNames.forEach((themeName) => {
  test(`market settles a three-pick cash purchase with distinct groups under ${themeName}`, () => {
    const input = fixtures.find(({ id }) => {
      return id === "exact-spend-cash";
    })!.input;
    const draw = (frame: number) => {
      return STAGE.draw({ input, themeName, frame });
    };
    assert.equal(getDrawnStockPaintFromMarkup(draw(11.75)).texts.length, 0);
    [47, 65, 83].forEach((dock, index) => {
      assert.match(draw(dock - 0.25), new RegExp(`data-total="${index * 9}"`));
      assert.match(draw(dock), new RegExp(`data-total="${(index + 1) * 9}"`));
    });
    assert.doesNotMatch(draw(86.75), /data-tender=/);
    assert.match(draw(87), /data-tender="cash"[^>]*data-owner="shopper"/);
    const beforeDock = draw(131.75);
    assert.match(beforeDock, /data-tender="cash"[^>]*data-owner="transfer"/);
    assert.match(beforeDock, /data-balance="27"/);
    const docked = draw(132);
    assert.match(docked, /data-tender="cash"[^>]*data-owner="retailer"/);
    assert.match(docked, /data-balance="0"/);
    assert.equal(docked, draw(149.75));
    assert.doesNotMatch(docked, /NaN|Infinity/);
    const { texts } = getDrawnStockPaintFromMarkup(docked);
    texts.forEach((first, index) => {
      assert.ok(
        first.left >= 0 &&
          first.right <= 960 &&
          first.top >= 0 &&
          first.bottom <= 600,
        JSON.stringify(first),
      );
      texts.slice(index + 1).forEach((second) => {
        assert.ok(
          first.right <= second.left ||
            second.right <= first.left ||
            first.bottom <= second.top ||
            second.bottom <= first.top,
          JSON.stringify({ first, second }),
        );
      });
    });
  });
});

test("a custom empty label stays empty and balance visibility does not change payment", () => {
  const input = {
    ...DEFAULT_INPUT,
    labels: { ...DEFAULT_INPUT.labels, remaining: "" },
  };
  const settled = STAGE.draw({ input, frame: 150 });
  assert.match(settled, /data-balance="3"/);
  assert.doesNotMatch(settled, /Available credits|Credits kept for later/);
  const hidden = STAGE.draw({
    input: { ...input, showRemainingBalance: false },
    frame: 150,
  });
  assert.doesNotMatch(hidden, /data-balance=/);
  assert.match(hidden, /data-tender-total="5"/);
});

function _assertPaperClearance({
  markup,
  frame,
  paper,
}: Readonly<{
  markup: string;
  frame: number;
  paper: { left: number; right: number; top: number; bottom: number };
}>): void {
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  texts
    .filter(({ attributes }) => {
      return attributes["data-tender-total"] === undefined;
    })
    .forEach((text) => {
      assert.ok(
        text.bottom <= paper.top ||
          paper.bottom <= text.top ||
          text.right <= paper.left ||
          paper.right <= text.left,
        JSON.stringify({ frame, text, paper }),
      );
    });
}

["wildest-lines", "overshooting-travel", "anticipating-travel"].forEach(
  (themeName) => {
    test(`the tender keeps one continuous path below the basket and checkout text under ${themeName}`, () => {
      const input = fixtures.find(({ id }) => {
        return id === "rightmost-selections";
      })!.input;
      let previous = 0;
      Array.from({ length: 81 }, (_, index) => {
        return 112 + index / 4;
      }).forEach((frame) => {
        const markup = STAGE.draw({ input, frame, themeName });
        const tender = [
          ...markup.matchAll(
            /<g data-tender="[^"]+" data-x="([^"]+)" data-owner="([^"]+)"[^>]*translate\(([^ ]+) ([^)]+)\)/g,
          ),
        ];
        assert.equal(tender.length, 1);
        const [, , owner, px, py] = tender[0];
        const x = Number(px);
        const y = Number(py);
        assert.ok(x >= previous);
        previous = x;
        assert.equal(owner, frame >= 132 ? "retailer" : "transfer");
        assert.equal(x === 771, frame >= 132);
        // Includes the note shape, 3-unit outline and sketch room.
        const paper = {
          left: x - 47,
          right: x + 47,
          top: y - 20,
          bottom: y + 20,
        };
        assert.ok(
          paper.top > 468 &&
            paper.bottom < 600 &&
            paper.left > 0 &&
            paper.right < 960,
        );
        _assertPaperClearance({ markup, frame, paper });
      });
    });
  },
);

test("the printed count clears contrast against its paper under built-in and light themes", () => {
  const input = fixtures.find(({ id }) => {
    return id === "exact-spend-cash";
  })!.input;
  [
    "classic",
    "avandar",
    "figtree-studio",
    "inter-studio",
    "light-and-clear",
  ].forEach((themeName) => {
    const {
      semantic: { color },
    } = STAGE.getTheme(themeName);
    const ground = getOpaqueColor({
      color: color.surface,
      behind: color.ground,
    });
    const { texts } = getDrawnStockPaintFromMarkup(
      STAGE.draw({ input, frame: 150, themeName }),
    );
    const amounts = texts.filter((text) => {
      return text.attributes["data-tender-total"] !== undefined;
    });
    assert.ok(amounts.length > 0, themeName);
    amounts.forEach(({ lines }) => {
      lines.forEach(({ fill, opacity, fillOpacity }) => {
        const ratio = getPaintedContrast({
          fill,
          opacity: opacity * fillOpacity,
          ground,
        });
        assert.ok(ratio >= 4.5, `${themeName}: ${ratio}`);
      });
    });
  });
});

/** The shopper's painted figure and arms at one frame. */
function _getShopper(markup: string): {
  x: number;
  y: number;
  arm: number[][];
  tenderArm: number[][] | undefined;
} {
  const [arm, tenderArm] = ["data-market-arm", "data-tender-arm"].map(
    (name) => {
      const path = markup.match(
        new RegExp(`<path\\b(?=[^>]*\\b${name})[^>]*\\sd="([^"]+)"`),
      );
      return path
        ? [...path[1].matchAll(/[ML]([^ ]+) ([^ ML]+)/g)].map(([, x, y]) => {
            return [Number(x), Number(y)];
          })
        : undefined;
    },
  );
  assert.ok(arm);
  return { x: arm[0][0], y: arm[0][1], arm, tenderArm };
}

/** Points close together along an arm from shoulder to hand. */
function _getPointsOnPath(path: number[][]): number[][] {
  return path.slice(1).flatMap(([toX, toY], index) => {
    const [fromX, fromY] = path[index];
    return Array.from({ length: 51 }, (_, step) => {
      return [
        fromX + (step / 50) * (toX - fromX),
        fromY + (step / 50) * (toY - fromY),
      ];
    });
  });
}

/** The left edge of the basket's left rim at one height. */
function _getRimAtHeight(y: number): number {
  return 304 + (15 * (y - 390)) / 71 - 4.5;
}

test("the shopper stays out of the basket and in front of the shelf", () => {
  fixtures.forEach(({ input }) => {
    let previous: number[] | undefined;
    Array.from({ length: 121 * 4 }, (_, index) => {
      return 12 + index / 4;
    }).forEach((frame) => {
      const { x, y } = _getShopper(STAGE.draw({ input, frame }));
      const at = `f${frame}: ${x},${y}`;
      // Feet reach 17 below the shoulder and arms 9 to each side.
      if (y + 17 > 384) {
        assert.ok(x + 9 < _getRimAtHeight(Math.max(390, y - 14)), at);
      }
      assert.ok(y - 15 > 291, at);
      if (previous) {
        const step = Math.hypot(x - previous[0], y - previous[1]);
        assert.ok(step <= 45, `${at} moved ${step} in a quarter frame`);
      }
      previous = [x, y];
    });
  });
});

test("the paying arm clears the rim and every word", () => {
  fixtures.forEach(({ input }) => {
    const reached = Array.from({ length: 33 * 4 }, (_, index) => {
      return 87 + index / 4;
    }).filter((frame) => {
      const markup = STAGE.draw({ input, frame });
      const { tenderArm } = _getShopper(markup);
      const { texts } = getDrawnStockPaintFromMarkup(markup);
      _getPointsOnPath(tenderArm ?? []).forEach(([pointX, pointY]) => {
        assert.ok(
          pointY < 390 || pointY > 466 || pointX + 3 < _getRimAtHeight(pointY),
          `f${frame}: rim at ${pointX},${pointY}`,
        );
        texts.forEach((text) => {
          assert.ok(
            pointX + 2 < text.left ||
              pointX - 2 > text.right ||
              pointY + 2 < text.top ||
              pointY - 2 > text.bottom,
            `f${frame}: ${text.label} at ${pointX},${pointY}`,
          );
        });
      });
      return tenderArm !== undefined;
    });
    assert.ok(reached.length > 0);
  });
});

test("the basket's name, price and unit share one line", () => {
  const { texts } = getDrawnStockPaintFromMarkup(
    STAGE.draw({ input: DEFAULT_INPUT, frame: 150 }),
  );
  const price = texts.find(({ attributes }) => {
    return attributes["data-total"] !== undefined;
  });
  const name = texts.find(({ label }) => {
    return label === DEFAULT_INPUT.labels.total;
  });
  assert.ok(price && name);
  assert.ok(
    Math.abs(Number(price.attributes.y) - Number(name.attributes.y)) <= 2,
  );
  assert.ok(price.left - name.right > 0 && price.left - name.right < 40);
});

test("the shopper holds the tender until it leaves for the vendor", () => {
  fixtures.forEach(({ input }) => {
    const { tenderArm } = _getShopper(STAGE.draw({ input, frame: 111.75 }));
    assert.ok(tenderArm);
    // The voucher or banknote spans 180 to 268 and starts at 524.
    const [handX, handY] = tenderArm.at(-1)!;
    assert.ok(handX > 180 && handX < 268 && handY >= 524 && handY < 541);
    [86.75, 116].forEach((frame) => {
      assert.equal(
        _getShopper(STAGE.draw({ input, frame })).tenderArm,
        undefined,
      );
    });
  });
});

[
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
  "overshooting-travel",
  "anticipating-travel",
  "slowest-everything",
].forEach((themeName) => {
  test(`the shopper's arm never lies over the face of a good under ${themeName}`, () => {
    fixtures.forEach(({ input }) => {
      Array.from({ length: 56 * 4 }, (_, index) => {
        return 33 + index / 4;
      }).forEach((frame) => {
        const markup = STAGE.draw({ input, frame, themeName });
        const { arm } = _getShopper(markup);
        const goods = [
          ...markup.matchAll(
            /<g data-product="[^"]*" data-owner="[^"]*" data-x="([^"]+)" data-y="([^"]+)"/g,
          ),
        ].map(([, x, y]) => {
          return [Number(x), Number(y)];
        });
        assert.equal(goods.length, input.products.length);
        _getPointsOnPath(arm).forEach(([x, y]) => {
          goods.forEach(([goodX, goodY]) => {
            // The hand grips the right edge, 23 from the middle.
            assert.ok(
              Math.abs(x - goodX) >= 22.5 || Math.abs(y - goodY) >= 24,
              `f${frame}: arm at ${x},${y} over the good at ${goodX},${goodY}`,
            );
          });
        });
      });
    });
  });
});
