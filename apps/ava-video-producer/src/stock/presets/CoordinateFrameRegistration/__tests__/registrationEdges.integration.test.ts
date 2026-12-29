import assert from "node:assert/strict";
import test from "node:test";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { CoordinateFrameRegistration } from "../CoordinateFrameRegistration";
import { inputSchema, type Input } from "../CoordinateFrameRegistration.schema";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { GRID } from "../registrationPlaces.constants";
import {
  getTaggedTexts,
  getWithoutKeys,
  makeInputFromPlaces,
  makeSeries,
  REGISTRATION_INPUTS,
  registrationStage,
} from "./registrationStage";
import { prop } from "@avandar/utils";

const { draw, themeNames } = registrationStage;

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** One theme for every built-in font, and one with the widest letters. */
const WIDTH_THEMES = [
  "classic",
  "figtree-studio",
  "inter-studio",
  "widest-tracking-inter-studio",
];

const GRID_BOTTOM = GRID.top + GRID.size;
/** Under the row of numbers and above the names of the landmarks. */
const ROW_BOTTOM = LABEL_ROOMS.overlayName.bottom + 1;
/** Words closer than this read as one. */
const LEAST_SPACE = 4;

/** The numbers at the edges by their place, for example `x:0 -12.25`. */
function _getEdges(markup: string): string[] {
  return getTaggedTexts({ markup, name: "data-overlay-edge" }).map(
    ({ tag, label }) => {
      return `${tag} ${label}`;
    },
  );
}

/**
 * The least space between two words of the row under the first grid: the
 * second grid's numbers and its name.
 */
function _getLeastSpace(markup: string): number {
  const row = getWordsFromMarkup(getWithoutKeys(markup))
    .filter(({ top, bottom }) => {
      return top > GRID_BOTTOM && bottom < ROW_BOTTOM;
    })
    .sort((one, other) => {
      return one.left - other.left;
    });
  assert.ok(row.length >= 2, `${row.length} words in the row`);
  return Math.min(
    ...row.slice(1).map(({ left }, index) => {
      return left - row[index].right;
    }),
  );
}

/** Two landmarks that every transform here keeps inside the second grid. */
function _makeInput(transform: Readonly<Input["transform"]>): Input {
  const getPlaces = ({
    scale,
    offset,
  }: Readonly<{ scale: number; offset: number }>): [number, number] => {
    const least = Math.max(0, -offset / scale);
    const most = Math.min(100, (100 - offset) / scale);
    return [0.4, 0.6].map((share) => {
      return Math.round(least + (most - least) * share);
    }) as [number, number];
  };
  const { scaleX, scaleY, offsetX, offsetY } = transform;
  const across = getPlaces({ scale: scaleX, offset: offsetX });
  const down = getPlaces({ scale: scaleY, offset: offsetY });
  return makeInputFromPlaces({
    places: [
      [across[0], down[0]],
      [across[1], down[1]],
    ],
    transform,
  });
}

test("an edge with a sign and two decimals is written out on both axes", () => {
  const input = _makeInput({
    scaleX: 0.5,
    scaleY: 0.4,
    offsetX: -12.25,
    offsetY: -10.55,
  });
  BUILT_IN.forEach((themeName) => {
    [73, 110, 150].forEach((frame) => {
      assert.deepEqual(
        _getEdges(draw({ input, frame, themeName })),
        ["x:0 -12.25", "x:100 37.75", "y:0 -10.55", "y:100 29.45"],
        `${themeName} f${frame}`,
      );
    });
  });
});

/** Edges with the longest numbers below nought and close to a hundred. */
const LONG_EDGES: Record<string, Input> = {
  belowNought: REGISTRATION_INPUTS.longEdges,
  closeToHundred: _makeInput({
    scaleX: 0.49,
    scaleY: 0.49,
    offsetX: 49.88,
    offsetY: 49.88,
  }),
};

test("the longest edges are drawn in every theme and touch no other word", () => {
  Object.entries(LONG_EDGES).forEach(([name, input]) => {
    themeNames.forEach((themeName) => {
      [47, 72, 73, 110].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.equal(_getEdges(markup).length, 4, where);
        assert.deepEqual(
          listWordClashes({ markup: getWithoutKeys(markup) }),
          [],
          where,
        );
      });
    });
  });
});

test("the numbers and the name under the first grid stand well apart", () => {
  Object.entries(LONG_EDGES).forEach(([name, input]) => {
    themeNames.forEach((themeName) => {
      [47, 60, 72, 73, 110].forEach((frame) => {
        const space = _getLeastSpace(draw({ input, frame, themeName }));
        assert.ok(
          space >= LEAST_SPACE,
          `${name} ${themeName} f${frame}: ${space}`,
        );
      });
    });
  });
});

test("large and widely spaced letters shrink until the edges fit", () => {
  const themeName = "wide-letters";
  const stage = makePresetStage<Input>({
    presetId: "coordinate-frame-registration",
    Preset: CoordinateFrameRegistration,
    inputSchema,
    themes: [
      {
        name: themeName,
        themeId: "inter-studio",
        patches: [
          {
            fontSizes: { "3xs": "20px" },
            other: {
              video: {
                semantic: {
                  text: { graphic: { data: { letterSpacing: 0.4 } } },
                },
              },
            },
          },
        ],
      },
    ],
  });
  Object.values(LONG_EDGES).forEach((input) => {
    const markup = stage.draw({ input, frame: 73, themeName });
    assert.equal(_getEdges(markup).length, 4);
    assert.ok(_getLeastSpace(markup) >= LEAST_SPACE);
  });
});

test("the name of the second grid stays where it is while the edges change", () => {
  Object.entries(LONG_EDGES).forEach(([name, input]) => {
    themeNames.forEach((themeName) => {
      const places = [47, 60, 72, 73, 110].map((frame) => {
        const markup = draw({ input, frame, themeName });
        const names = getWordsFromMarkup(markup).filter(({ label, top }) => {
          return label === input.frames.target && top > GRID_BOTTOM;
        });
        assert.equal(names.length, 1, `${name} ${themeName} f${frame}`);
        return names[0].left;
      });
      assert.equal(new Set(places).size, 1, `${name} ${themeName}`);
    });
  });
});

test("no number leaves at the moment when the edges get their decimals", () => {
  const inputs = { ...LONG_EDGES, changed: REGISTRATION_INPUTS.changed };
  Object.entries(inputs).forEach(([name, input]) => {
    themeNames.forEach((themeName) => {
      const [before, after] = [72, 73].map((frame) => {
        const markup = draw({ input, frame, themeName });
        return getTaggedTexts({ markup, name: "data-overlay-number" }).map(
          prop("tag"),
        );
      });
      assert.deepEqual(after, before, `${name} ${themeName}`);
    });
  });
});

test("any transform with two decimals is drawn with space between numbers", () => {
  const getShare = makeSeries(12);
  const getScale = (): number => {
    return Math.round(25 + getShare() * 175) / 100;
  };
  const getOffset = (scale: number): number => {
    // Some of the second grid has to lie over the first one.
    const least = Math.max(-50, 5 - 100 * scale);
    return Math.round((least + getShare() * (50 - least)) * 100) / 100;
  };
  Array.from({ length: 400 }).forEach(() => {
    const [scaleX, scaleY] = [getScale(), getScale()];
    const transform = {
      scaleX,
      scaleY,
      offsetX: getOffset(scaleX),
      offsetY: getOffset(scaleY),
    };
    const input = _makeInput(transform);
    WIDTH_THEMES.forEach((themeName) => {
      const where = `${themeName} ${JSON.stringify(transform)}`;
      assert.doesNotThrow(() => {
        const space = _getLeastSpace(draw({ input, frame: 73, themeName }));
        assert.ok(space >= LEAST_SPACE, `${where}: ${space}`);
      }, where);
    });
  });
});
