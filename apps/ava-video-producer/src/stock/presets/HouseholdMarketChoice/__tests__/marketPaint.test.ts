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
