import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getOpaqueColor } from "../../AidCargoModeHandoff/cargoLook/getOpaqueColor";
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
    makeClassicTheme({
      name: "zero-tempo",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ],
});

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
        assert.match(markup, /data-recipient-body="454"/);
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
