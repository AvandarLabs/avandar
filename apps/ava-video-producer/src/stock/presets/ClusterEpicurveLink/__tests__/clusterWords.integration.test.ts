import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  CLUSTER_INPUT_NAMES,
  CLUSTER_INPUTS,
  clusterStage,
  getPins,
  getUnits,
} from "./clusterStage";

const { dimmedThemes, draw, getTheme, paintThemes } = clusterStage;

CLUSTER_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = CLUSTER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [47, 85, 150].forEach((frame) => {
        const where = `${themeName} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const words = getWordsFromMarkup(markup);
        const marks = getPaintedInkFromMarkup(markup).filter(
          ({ data, left, right, top, bottom }) => {
            // Rough outlines and slanted lines fill less than their box. They
            // are looked at along their way below.
            const isLine =
              data["data-identity-guide"] !== undefined ||
              data["data-pin-tie"] !== undefined ||
              data["data-rough-shape"] !== undefined ||
              data["data-rough-box"] !== undefined;
            return !isLine && (right - left <= 14 || bottom - top <= 14);
          },
        );
        words.forEach((word, index) => {
          const { left, top, right, bottom, label } = word;
          assert.ok(
            left >= 0 && top >= 0 && right <= 960 && bottom <= 600,
            `${where} ${label} is off the stage`,
          );
          const struck = [...words.slice(index + 1), ...marks].filter(
            (other) => {
              return isOverlapping(word, other);
            },
          );
          assert.deepEqual(struck, [], `${where} ${label}`);
        });
      });
    });
  });
});

test("numbers can be read on their pin and block while the color turns", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "dense"] as const).forEach((name) => {
      const input = CLUSTER_INPUTS[name];
      [12, 39.75, 40, 40.25, 41, 42, 43, 44, 46, 60, 61.5, 150].forEach(
        (frame) => {
          const markup = draw({ frame, input, themeName });
          const marks = [getPins, getUnits].flatMap((getMarks) => {
            return getMarks({ markup, input });
          });
          const inks = [
            ...markup.matchAll(
              /data-(?:map|histogram)-case="[^]*?<text[^>]* fill="([^"]*)"/g,
            ),
          ].map(([, fill]) => {
            return fill;
          });
          assert.equal(inks.length, marks.length);
          marks.forEach(({ color, opacity }, index) => {
            const contrast = getPaintedContrast({
              fill: inks[index],
              opacity: 1,
              ground: _getOpaque({ color, opacity, ground }),
            });
            const where = `${themeName} ${name} f${frame} ${index}`;
            assert.ok(contrast >= 4.5, `${where} ${contrast}`);
          });
        },
      );
    });
  });
});

/** The color a mark leaves on the stage. */
function _getOpaque({
  color,
  opacity,
  ground,
}: Readonly<{ color: string; opacity: number; ground: string }>): string {
  const [ink, behind] = [color, ground].map((hex) => {
    return (hex.slice(1).match(/../g) ?? []).map((pair) => {
      return Number.parseInt(pair, 16);
    });
  });
  const alpha = ((ink[3] ?? 255) / 255) * opacity;
  return `#${[0, 1, 2]
    .map((channel) => {
      return Math.round(alpha * ink[channel] + (1 - alpha) * behind[channel])
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

test("a quiet case is seen, and is never stronger than one that was found", () => {
  [...INK_THEMES, ...dimmedThemes].forEach((themeName) => {
    const isOwn = dimmedThemes.includes(themeName);
    const { ground } = getTheme(isOwn ? "classic" : themeName).semantic.color;
    const input = CLUSTER_INPUTS.default;
    const units = getUnits({
      markup: draw({ frame: 150, input, themeName }),
      input,
    });
    const [found, quiet] = [units[0], units[3]].map(({ color, opacity }) => {
      return getPaintedContrast({ fill: color, opacity, ground });
    });
    assert.ok(quiet >= 1.15, `${themeName} ${quiet}`);
    assert.ok(quiet < 0.6 * found, `${themeName} ${quiet} ${found}`);
  });
});
