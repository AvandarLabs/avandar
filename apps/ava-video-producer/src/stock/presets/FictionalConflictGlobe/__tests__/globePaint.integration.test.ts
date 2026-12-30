import assert from "node:assert/strict";
import test from "node:test";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import {
  GLOBE_INPUTS,
  globeStage,
  PAINT_THEMES,
  TIMING_THEMES,
} from "./globeStage";

const { draw } = globeStage;

/** A mixed color with its share after the second color, as it can be read. */
function _getMixWithShareLast(color: string): string {
  return color.replace(
    /^color-mix\(in oklab, (\S+) ([\d.]+)%, (\S+)\)$/u,
    (_mix, to: string, share: string, from: string) => {
      return `color-mix(in oklab, ${from}, ${to} ${share}%)`;
    },
  );
}

test("a case off view is quieter than one in view in every theme", () => {
  PAINT_THEMES.forEach((themeName) => {
    const markup = draw({ frame: 30, input: GLOBE_INPUTS.default, themeName });
    const { ground } = globeStage.getTheme(themeName).semantic.color;
    const getStrengths = (view: string): number[] => {
      return markup
        .split("data-incident-label=")
        .slice(1)
        .filter((row) => {
          return row.includes(`data-view="${view}"`);
        })
        .flatMap((row) => {
          return [...row.matchAll(/<text[^>]*fill="([^"]*)"[^>]*>/g)].slice(1);
        })
        .map(([, foreground]) => {
          return TextContrast.getContrastRatioFromColors({
            foreground: _getMixWithShareLast(foreground),
            background: ground,
          });
        });
    };
    const [front, off] = [getStrengths("front"), getStrengths("off")];
    assert.ok(front.length > 0 && off.length > 1, themeName);
    assert.ok(
      Math.max(...off) < Math.min(...front),
      `${themeName}: ${off} against ${front}`,
    );
  });
});

test("nothing shows before its cue at any quarter frame in any theme", () => {
  TIMING_THEMES.forEach((themeName) => {
    [11, 11.25, 11.5, 11.75].forEach((frame) => {
      const markup = draw({
        frame,
        input: GLOBE_INPUTS.withoutLabels,
        themeName,
      });
      assert.match(markup, /<g opacity="0"/, `${themeName} f${frame}`);
    });
  });
});

test("every label follows the theme's type scale as far as it has room", () => {
  const getSizes = (themeName: string): number[] => {
    const input = GLOBE_INPUTS.default;
    const markup = draw({ frame: 30, input, themeName });
    const sizes = [...markup.matchAll(/font-size="([^"]*)"/g)].map(
      ([, size]) => {
        return Number(size);
      },
    );
    return [...new Set(sizes)].sort((one, other) => {
      return one - other;
    });
  };
  assert.deepEqual(getSizes("classic"), [12, 14, 16, 24]);
  assert.deepEqual(getSizes("every-step-at-12"), [12]);
  // The numbers of the cases keep the size of their boxes.
  assert.deepEqual(getSizes("every-step-at-20"), [12, 20]);
});
