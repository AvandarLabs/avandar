import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { assertWordsStayClear } from "../../PrivateCaseConversation/__tests__/assertWordsStayClear";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { ServiceInkGeometry } from "./servicePaint/ServiceInkGeometry";
import {
  getInk,
  JOURNEYS,
  NAMED_INPUTS,
  serviceStage,
  SHAPE_THEMES,
  TYPE_THEMES,
} from "./servicePaint/serviceStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Input } from "../ChosenServiceAccess.schema";

type Drawing = { input: Input; frame: number; themeName?: string };

/** The least contrast a small text has with what it stands on. */
const LEAST_CONTRAST = 4.5;

const INPUTS: Readonly<Record<string, Input>> = {
  ...NAMED_INPUTS,
  "three-doors": JOURNEYS["3 services, water, clear-entrance, walking"],
};

function _getTexts(drawing: Readonly<Drawing>): DrawnText[] {
  return getDrawnStockPaintFromMarkup(serviceStage.draw(drawing)).texts;
}

/** Every text a frame shows, from top to bottom and left to right. */
function _getAuthoredTexts({ input, frame }: Readonly<Drawing>): string[] {
  const { services, labels, showChoiceLabel, scenarioCaption } = input;
  return [
    ...services.map(prop("label")),
    ...(showChoiceLabel && frame >= 30 ? [labels.choice] : []),
    labels.participant,
    labels.staff,
    scenarioCaption,
  ].filter(Boolean);
}

/** What is left of a text without the places it may break at. */
function _getLetters(text: string): string {
  return text.replaceAll(/\s/g, "");
}

TYPE_THEMES.forEach((themeName) => {
  test(`${themeName}: every word is whole, on the stage, and off all others`, () => {
    Object.entries(INPUTS).forEach(([name, input]) => {
      [28, 30, 64, 104].forEach((frame) => {
        const drawing = { input, frame, themeName };
        const texts = _getTexts(drawing);
        const message = `${name} f${frame}`;
        assert.deepEqual(
          texts
            .map(({ lines }) => {
              return _getLetters(lines.map(prop("text")).join(""));
            })
            .filter(Boolean)
            .sort(),
          _getAuthoredTexts(drawing).map(_getLetters).sort(),
          message,
        );
        const obstacles = getInk(drawing).map((shape) => {
          return ServiceInkGeometry.getBounds([shape]);
        });
        assertWordsStayClear({
          texts,
          message,
          getObstacles: () => {
            return obstacles;
          },
        });
      });
    });
  });
});

SHAPE_THEMES.forEach((themeName) => {
  test(`${themeName}: every word reads on the ground it stands on`, () => {
    const { ground } = serviceStage.getTheme(themeName).semantic.color;
    const drawing = { input: NAMED_INPUTS.default, frame: 30, themeName };
    _getTexts(drawing).forEach(({ label, attributes }) => {
      const contrast = getPaintedContrast({
        fill: attributes.fill,
        opacity: Number(attributes["fill-opacity"] ?? attributes.opacity ?? 1),
        ground,
      });
      assert.ok(contrast >= LEAST_CONTRAST, `${label}: ${contrast}`);
    });
  });

  test(`${themeName}: no shape is heavy or rough enough to reach a word`, () => {
    ["default", "dense", "changed"].forEach((name) => {
      [30, 64, 104].forEach((frame) => {
        const drawing = { input: NAMED_INPUTS[name], frame, themeName };
        const obstacles = getInk(drawing).map((shape) => {
          return ServiceInkGeometry.getBounds([shape]);
        });
        assertWordsStayClear({
          texts: _getTexts(drawing),
          message: `${name} f${frame}`,
          getObstacles: () => {
            return obstacles;
          },
        });
      });
    });
  });
});

/** The size of each text of the default input, under a theme. */
function _getSizes(themeName: string): Record<string, number> {
  return Object.fromEntries(
    _getTexts({ input: NAMED_INPUTS.default, frame: 30, themeName }).map(
      ({ label, fontSize }) => {
        return [label, fontSize];
      },
    ),
  );
}

test("the words are as large as the theme's steps where they fit", () => {
  const { labels, services, scenarioCaption } = NAMED_INPUTS.default;
  const names = [
    ...services.map(prop("label")),
    labels.choice,
    labels.participant,
    labels.staff,
  ];
  const usual = _getSizes("classic");
  const large = _getSizes("every-step-of-classic-at-96");
  assert.deepEqual(
    names.map((name) => {
      return usual[name];
    }),
    [14, 14, 14, 14, 14],
  );
  assert.equal(usual[scenarioCaption], 12);
  Object.entries(usual).forEach(([label, size]) => {
    assert.ok(large[label] > size, `${label} ignores the theme's step`);
  });
  // The names of the services are of one kind, and so are the two people.
  assert.equal(large[names[0]], large[names[1]]);
  assert.equal(large[labels.participant], large[labels.staff]);
});

test("nothing keeps a value of Classic when the theme replaces all of them", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "chosen-service-access",
      schemaVersion: 1,
      input: NAMED_INPUTS.default,
    },
    frames: [28, 30, 64, 104, 150],
    marks: [
      "data-choice-point",
      "data-choice-label",
      "data-staff-arm",
      "data-participant-far-arm",
    ],
  });
});
