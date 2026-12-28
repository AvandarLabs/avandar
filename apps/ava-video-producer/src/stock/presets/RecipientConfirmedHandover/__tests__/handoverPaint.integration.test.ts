import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { RecipientConfirmedHandover } from "../RecipientConfirmedHandover";
import { DENSE_INPUT, fixtures } from "../RecipientConfirmedHandover.fixtures";
import { inputSchema } from "../RecipientConfirmedHandover.schema";

const STAGE = makePresetStage({
  presetId: "recipient-confirmed-handover",
  Preset: RecipientConfirmedHandover,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "md"],
      textRoles: ["secondary"],
    }),
    ...[0.125, 0.24, 0.4].map((letterSpacing) => {
      return makeClassicTheme({
        name: `wide-letters-${letterSpacing}`,
        semantic: {
          text: {
            graphic: { data: { letterSpacing }, secondary: { letterSpacing } },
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
    // Initials in the widest letters of each measured studio font.
    ...["figtree-studio", "inter-studio"].flatMap((themeId) => {
      return [0.24, 0.3, 0.4].map((letterSpacing) => {
        return {
          name: `wide-initials-${themeId}-${letterSpacing}`,
          themeId,
          patches: [
            {
              other: {
                video: {
                  semantic: { text: { graphic: { data: { letterSpacing } } } },
                },
              },
            },
          ],
        };
      });
    }),
    makeClassicTheme({
      name: "zero-tempo",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ],
});

type Box = { left: number; right: number; top: number; bottom: number };

function _doBoxesMeet({
  first,
  second,
}: Readonly<{ first: Box; second: Box }>): boolean {
  return (
    first.left < second.right &&
    second.left < first.right &&
    first.top < second.bottom &&
    second.top < first.bottom
  );
}

/** Every unit's painted card, with its 4-unit outline. */
function _getUnits(
  markup: string,
): Array<Box & { key: string; owner: string }> {
  return [
    ...markup.matchAll(
      /<g data-good="([^"]*)" data-unit="([^"]*)" data-owner="([^"]*)" data-x="([^"]*)" data-y="([^"]*)"/g,
    ),
  ].map(([, good, unit, owner, unitX, unitY]) => {
    const [x, y] = [Number(unitX), Number(unitY)];
    return {
      key: `${good}:${unit}`,
      owner,
      left: x - 14,
      right: x + 14,
      top: y - 16,
      bottom: y + 16,
    };
  });
}

/** Shoulder, elbow and hand. */
function _getArm(markup: string): number[][] {
  const arm = markup.match(/data-recipient-arm[^>]*><path[^>]*\sd="([^"]+)"/);
  assert.ok(arm);
  return [...arm[1].matchAll(/[ML]([^ ]+) ([^ ML]+)/g)].map(([, x, y]) => {
    return [Number(x), Number(y)];
  });
}

/** Walks along the path in short steps and looks for a point in the box. */
function _doesPathCross({
  path,
  box,
}: Readonly<{ path: number[][]; box: Box }>): boolean {
  return path.slice(1).some(([x, y], index) => {
    const [fromX, fromY] = path[index];
    return Array.from({ length: 101 }, (_, step) => {
      return step / 100;
    }).some((share) => {
      const pointX = fromX + share * (x - fromX);
      const pointY = fromY + share * (y - fromY);
      return (
        pointX > box.left &&
        pointX < box.right &&
        pointY > box.top &&
        pointY < box.bottom
      );
    });
  });
}

function _assertClearText(markup: string): void {
  const { texts } = getDrawnStockPaintFromMarkup(markup);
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
}

STAGE.themeNames.forEach((themeName) => {
  test(`handover settles four counting rows and a matched copy pair under ${themeName}`, () => {
    const input = fixtures.find(({ id }) => {
      return id === "all-four-counting-rows";
    })!.input;
    const draw = (frame: number) => {
      return STAGE.draw({ input, themeName, frame });
    };
    assert.equal(getDrawnStockPaintFromMarkup(draw(11.75)).texts.length, 0);
    [42, 54, 66, 78, 90].forEach((dock, index) => {
      [dock - 0.25, dock, dock + 0.25].forEach((frame, sample) => {
        const markup = draw(frame);
        assert.doesNotMatch(markup, /NaN|Infinity/);
        assert.equal(
          (markup.match(/data-owner="basket"/g) ?? []).length,
          index + Number(sample > 0),
        );
        assert.match(markup, /data-recipient-body="480"/);
      });
    });
    assert.doesNotMatch(draw(111.75), /data-acknowledgement/);
    assert.doesNotMatch(draw(127.75), /data-receipt-copy/);
    const held = draw(133);
    assert.deepEqual(
      [...held.matchAll(/data-copy-count="(\d)"/g)].map((match) => {
        return Number(match[1]);
      }),
      [1, 1, 2, 1, 1, 1, 2, 1],
    );
    assert.equal(held, draw(149.75));
    _assertClearText(held);
  });
});

test("five selected units keep a single carrier and clear the basket rim", () => {
  Array.from({ length: 58 * 4 }, (_, index) => {
    return 33 + index / 4;
  }).forEach((frame) => {
    const markup = STAGE.draw({ input: DENSE_INPUT, frame });
    const units = [
      ...markup.matchAll(
        /<g data-good="[^"]*" data-unit="[^"]*" data-owner="([^"]*)" data-x="([^"]*)" data-y="([^"]*)"/g,
      ),
    ];
    assert.ok(
      units.filter(([, owner]) => {
        return owner === "mat";
      }).length <= 1,
    );
    units.forEach(([, owner, x, y], index) => {
      // Includes the capped 4-unit outline and 1.5-unit sketch wobble.
      assert.ok(Number(x) + 16 < 665 && Number(y) + 18 < 441);
      if (owner === "mat") {
        units.forEach(([, , otherX, otherY], neighbor) => {
          assert.ok(
            neighbor === index ||
              Math.abs(Number(x) - Number(otherX)) >= 31 ||
              Math.abs(Number(y) - Number(otherY)) >= 35,
            `f${frame} unit ${index} at ${x},${y}, neighbor ${neighbor} at ${otherX},${otherY}`,
          );
        });
      }
    });
  });
});

test("the printed count clears contrast against its paper under built-in and light themes", () => {
  const input = fixtures.find(({ id }) => {
    return id === "all-four-counting-rows";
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
      return /^\d$/.test(text.label) && text.left >= 690;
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

test("the recipient's arm clears every waiting unit and the carried unit clears the words and the delivery worker", () => {
  fixtures.forEach(({ input }) => {
    const chosen = input.contents.flatMap(({ id, selectedUnits }) => {
      return Array.from({ length: selectedUnits }, (_, unit) => {
        return `${id}:${unit}`;
      });
    });
    Array.from({ length: 60 * 4 + 1 }, (_, index) => {
      return 33 + index / 4;
    }).forEach((frame) => {
      const markup = STAGE.draw({ input, frame });
      const units = _getUnits(markup);
      const arm = _getArm(markup);
      const held =
        chosen[Math.min(chosen.length - 1, Math.floor((frame - 33) / 12))];
      units.forEach((unit) => {
        // The hand touches one unit, from its reach until it lets go.
        assert.ok(
          unit.key === held || !_doesPathCross({ path: arm, box: unit }),
          `f${frame}: arm ${JSON.stringify(arm)} strikes ${JSON.stringify(unit)}`,
        );
        if (unit.owner !== "mat") {
          return;
        }
        [
          ...getDrawnStockPaintFromMarkup(markup).texts,
          { label: "worker", left: 328, right: 362, top: 98, bottom: 134 },
        ].forEach((other) => {
          assert.ok(
            !_doBoxesMeet({ first: unit, second: other }),
            `f${frame}: unit ${JSON.stringify(unit)} strikes ${other.label}`,
          );
        });
      });
    });
  });
});

test("the recipient stands between the mat and the basket, under their own label", () => {
  const markup = STAGE.draw({ input: fixtures[0].input, frame: 28 });
  const body = Number(markup.match(/data-recipient-body="([^"]+)"/)![1]);
  const mat = markup.match(/data-counting-mat="([^"]+)"/);
  assert.ok(mat);
  assert.ok(body - 10 > Number(mat[1]) && body + 10 < 520);
  const label = getDrawnStockPaintFromMarkup(markup).texts.find(
    propEq("label", "Household representative"),
  );
  // The delivery worker's bag ends at 362.
  assert.ok(label && label.left > 362 && label.left < body);
});

test("the mark and the copies are already visible on their cue frames", () => {
  const { input } = fixtures[0];
  (
    [
      [112, /<g opacity="([^"]+)" data-acknowledgement/],
      [128, /<g opacity="([^"]+)" data-receipt-copies/],
    ] as const
  ).forEach(([cue, pattern]) => {
    assert.doesNotMatch(STAGE.draw({ input, frame: cue - 0.25 }), pattern);
    const cued = STAGE.draw({ input, frame: cue }).match(pattern);
    assert.ok(cued && Number(cued[1]) > 0.1, `f${cue}: ${cued?.[1]}`);
  });
});

STAGE.themeNames.forEach((themeName) => {
  test(`the widest initials are drawn whole, on the paper and clear of the words under ${themeName}`, () => {
    ["WWW", "MMM"].forEach((initialsText) => {
      const input = {
        ...fixtures.find(({ id }) => {
          return id === "dense-initials-hidden-list";
        })!.input,
        initialsText,
      };
      const markup = STAGE.draw({ input, themeName, frame: 150 });
      _assertClearText(markup);
      const initials = getDrawnStockPaintFromMarkup(markup).texts.find(
        ({ label }) => {
          return label === initialsText;
        },
      );
      // The paper runs from 690 to 930, with an outline up to 6 wide.
      assert.ok(
        initials && initials.left > 693 && initials.right < 927,
        JSON.stringify(initials),
      );
    });
  });
});
