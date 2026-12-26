import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeVideoThemeSourceFromStockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  getQuarterFrames,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { CoordinateFrameRegistration } from "../CoordinateFrameRegistration";
import {
  getInks,
  getMarkBoxes,
  getPoints,
  getTaggedTexts,
  getWithoutKeys,
  makeCrowds,
  GRID_BOXES,
  REGISTRATION_INPUT_NAMES,
  REGISTRATION_INPUTS,
  registrationStage,
} from "./registrationStage";

const { draw, getTheme, paintThemes } = registrationStage;

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];

/** The numbers on marks and plates alone, with what each one stands on. */
function _getKeys(markup: string): Array<Word & { fill: string }> {
  return [
    ...markup.matchAll(/<g data-key-fill="([^"]*)"[^>]*>.*?<\/g>/g),
  ].flatMap(([group, fill]) => {
    return getWordsFromMarkup(`<svg>${group}</svg>`).map((word) => {
      return { ...word, fill };
    });
  });
}

/** Checks every number on a mark or a plate against what is under it. */
function _assertKeysAreReadable({
  markup,
  ground,
  where,
}: Readonly<{ markup: string; ground: string; where: string }>): void {
  const pairs = [
    ...markup.matchAll(
      /data-key-fill="([^"]*)"[^>]*>(?:(?!<\/g>).)*?<text[^>]* fill="([^"]*)"/g,
    ),
  ];
  assert.ok(pairs.length > 0, where);
  pairs.forEach(([, fill, ink]) => {
    const contrast = getPaintedContrast({
      fill: ink,
      opacity: 1,
      ground: fill,
    });
    assert.ok(contrast >= 4.5, `${where} ${contrast} on ${fill} ${ground}`);
  });
}

test("the number of a landmark is readable on its mark in any theme", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "closeTogether"] as const).forEach((name) => {
      [12, 80, 110].forEach((frame) => {
        const input = REGISTRATION_INPUTS[name];
        _assertKeysAreReadable({
          markup: draw({ input, frame, themeName }),
          ground,
          where: `${themeName} ${name} f${frame}`,
        });
      });
    });
  });
});

/** One frame with an accent of its own, under Classic. */
function _drawWithAccent(accent: string): string {
  return renderToStaticMarkup(
    createElement(CoordinateFrameRegistration, {
      input: REGISTRATION_INPUTS.default,
      frame: 110,
      accent,
      id: "faint-accent",
    }),
  );
}

test("numbers and marks stay visible on an accent close to the ground", () => {
  const { ground } = getTheme("classic").semantic.color;
  ["#24343f", "#0b1219", "#ffffff40", "#ffffff"].forEach((accent) => {
    const markup = _drawWithAccent(accent);
    _assertKeysAreReadable({ markup, ground, where: accent });
    const contrasts = getInks({ markup, name: "data-target-mark" }).map(
      ({ color, opacity }) => {
        return getPaintedContrast({ fill: color, opacity, ground });
      },
    );
    assert.ok(Math.max(...contrasts) >= 1.5, accent);
    assert.deepEqual(
      listFaintWords({ markup: getWithoutKeys(markup), ground }),
      [],
      accent,
    );
  });
});

function _getMostContrast({
  inks,
  ground,
}: Readonly<{ inks: readonly Ink[]; ground: string }>): number {
  return Math.max(
    ...inks.map(({ color, opacity }) => {
      return getPaintedContrast({ fill: color, opacity, ground });
    }),
  );
}

/** Classic on a light ground, with dark words and a pale line. */
const LIGHT_GROUND = "#eef2f5";
const LIGHT_SOURCE = makeVideoThemeSourceFromStockThemeExtreme({
  presetId: "coordinate-frame-registration",
  extreme: makeClassicTheme({
    name: "light-ground",
    semantic: {
      color: {
        ground: LIGHT_GROUND,
        surface: LIGHT_GROUND,
        text: "#14212b",
        textMuted: "#4a5a66",
        line: "#a9b7c1",
      },
    },
  }),
});

test("every word and number is readable on a light ground", () => {
  (["default", "changed", "crowdedCorner"] as const).forEach((name) => {
    [12, 73, 80, 110].forEach((frame) => {
      const markup = renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source: LIGHT_SOURCE,
          element: "none",
          children: createElement(CoordinateFrameRegistration, {
            input: REGISTRATION_INPUTS[name],
            frame,
            accent: "#4da3ff",
            id: "light-ground",
          }),
        }),
      );
      const where = `${name} f${frame}`;
      _assertKeysAreReadable({ markup, ground: LIGHT_GROUND, where });
      assert.deepEqual(
        listFaintWords({
          markup: getWithoutKeys(markup),
          ground: LIGHT_GROUND,
        }),
        [],
        where,
      );
    });
  });
});

test("the settled second grid never stands out more than the points", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = draw({
      input: REGISTRATION_INPUTS.default,
      frame: 110,
      themeName,
    });
    const getMost = (name: string): number => {
      return _getMostContrast({ inks: getInks({ markup, name }), ground });
    };
    const lines = getMost("data-overlay-line");
    assert.ok(lines <= getMost("data-source-mark") * 1.02, themeName);
    assert.ok(lines >= 1.4, `${themeName} ${lines}`);
  });
});

test("the lines of the second grid step back once they rest", () => {
  BUILT_IN.forEach((themeName) => {
    const [arrived, settled] = [73, 80].map((frame) => {
      const input = REGISTRATION_INPUTS.default;
      const markup = draw({ input, frame, themeName });
      return Math.max(
        ...getInks({ markup, name: "data-overlay-line" }).map(prop("opacity")),
      );
    });
    assert.ok(arrived >= 0.9, themeName);
    assert.ok(settled <= 0.7, `${themeName} ${settled}`);
  });
});

test("a landmark that is not found yet never stands out more than one that is", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = draw({
      input: REGISTRATION_INPUTS.default,
      frame: 86,
      themeName,
    });
    const getMost = (name: string): number => {
      return _getMostContrast({ inks: getInks({ markup, name }), ground });
    };
    const waiting = getMost("data-list-waiting");
    assert.ok(waiting <= getMost("data-list-target") * 1.02, themeName);
    assert.ok(waiting >= 1.4, `${themeName} ${waiting}`);
  });
});

/** Where each part of the picture may paint, up to half a heavy line. */
const STAGE: Box = { left: 34, top: 112, right: 926, bottom: 598 };

test("nothing leaves its place, however rough or thick the lines are", () => {
  ["rough-lines", "wildest-lines", "thickest-lines", "heavy-lines"].forEach(
    (themeName) => {
      REGISTRATION_INPUT_NAMES.forEach((name) => {
        [12, 60, 73, 82, 110].forEach((frame) => {
          const markup = draw({
            input: REGISTRATION_INPUTS[name],
            frame,
            themeName,
          });
          getPaintedInkFromMarkup(markup).forEach((ink) => {
            assert.ok(
              isInside(ink, STAGE),
              `${themeName} ${name} f${frame} ${JSON.stringify(ink)}`,
            );
          });
        });
      });
    },
  );
});

test("the number in a mark is clear of its outline", () => {
  ["classic", "inter-studio", "rough-lines", "wildest-lines", "thickest-lines"]
    .flatMap((themeName) => {
      return (["default", "dense"] as const).map((name) => {
        return { themeName, name };
      });
    })
    .forEach(({ themeName, name }) => {
      const input = REGISTRATION_INPUTS[name];
      const markup = draw({ input, frame: 110, themeName });
      const keys = _getKeys(markup);
      (["source", "target"] as const).forEach((grid) => {
        getPoints({ input, grid }).forEach((point, index) => {
          const where = `${themeName} ${name} ${grid} ${index}`;
          const key = keys.find(({ label, left, right, top, bottom }) => {
            return (
              label === String(index + 1) &&
              Math.abs((left + right) / 2 - point.x) < 1 &&
              Math.abs((top + bottom) / 2 - point.y) < 2
            );
          });
          assert.ok(key, `${where} has its number`);
          const halfWidth = (key.right - key.left) / 2;
          const halfHeight = Math.max(key.bottom - point.y, point.y - key.top);
          // A diamond is met at its slanted sides, a circle at its rim.
          const least =
            grid === "source"
              ? 10 - Math.hypot(halfWidth, halfHeight)
              : (13 - halfWidth - halfHeight) / Math.SQRT2;
          assert.ok(least >= 1.4, `${where} ${least}`);
        });
      });
    });
});

test("every landmark has its number once in both grids, clear of the others", () => {
  REGISTRATION_INPUT_NAMES.forEach((name) => {
    const input = REGISTRATION_INPUTS[name];
    BUILT_IN.forEach((themeName) => {
      if (name === "changed" && themeName.endsWith("studio")) {
        return;
      }
      const markup = draw({ input, frame: 110, themeName });
      (["source", "target"] as const).forEach((grid) => {
        const where = `${name} ${themeName} ${grid}`;
        const box = GRID_BOXES[grid];
        const labels = getTaggedTexts({ markup, name: `data-${grid}-key` });
        assert.deepEqual(
          labels.map(prop("label")).sort(),
          input.landmarks.map((_landmark, index) => {
            return String(index + 1);
          }),
          where,
        );
        const keys = _getKeys(markup).filter((key) => {
          return isInside(key, {
            left: box.left - 14,
            top: box.top - 14,
            right: box.right + 14,
            bottom: box.bottom + 14,
          });
        });
        assert.equal(keys.length, input.landmarks.length, where);
        keys.forEach((key, index) => {
          keys.slice(index + 1).forEach((other) => {
            assert.ok(
              !isOverlapping(key, other),
              `${where} ${key.label} runs into ${other.label}`,
            );
          });
        });
      });
    });
  });
});

test("the registration follows the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "coordinate-frame-registration",
      schemaVersion: 1,
      input: REGISTRATION_INPUTS.default,
    },
    frames: [20, 50, 60, 73, 81, 93, 110, 143],
    marks: [
      "data-overlay-line",
      "data-source-mark",
      "data-target-mark",
      "data-list-waiting",
      "data-rail",
    ],
  });
});
