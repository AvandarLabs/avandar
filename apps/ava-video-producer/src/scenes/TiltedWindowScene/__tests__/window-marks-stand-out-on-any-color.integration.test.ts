import assert from "node:assert/strict";
import test from "node:test";
import {
  drawFrame,
  findText,
  getOpacity,
  getStyle,
  getTheme,
  makeSource,
  readPlan,
} from "./windowFilm.fixtures";
import { THEME_ROWS } from "./windowThemeRows.fixtures";

const { TextContrast } =
  await import("../../../videoTheme/TextContrast/TextContrast");

const entrances = readPlan({ path: "vocabulary/window-entrances" });
const tour = readPlan({ path: "vocabulary/tilted-window" });
const FOOTNOTE = "Fictional demonstration data";
/** The captured list is painted on white. */
const LIST_COLOR = "#ffffff";

/** A color over an opaque one, as the browser mixes them. */
function _mixOver({
  color,
  ground,
}: Readonly<{ color: string; ground: string }>): string {
  const alpha = color.length === 9 ? Number.parseInt(color.slice(7), 16) : 255;
  const mixed = [1, 3, 5].map((start) => {
    const [top, below] = [color, ground].map((hex) => {
      return Number.parseInt(hex.slice(start, start + 2), 16);
    });
    return Math.round(below + ((top - below) * alpha) / 255)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${mixed.join("")}`;
}

function _getRatio({
  color,
  ground,
}: Readonly<{ color: string; ground: string }>): number {
  return TextContrast.getContrastRatioFromColors({
    foreground: _mixOver({ color, ground }),
    background: ground,
  });
}

/** The colors of the lines around the marked row, the inner one first. */
function _getOutlineColors(root: Element): string[] {
  const mark = Array.from(root.querySelectorAll("*")).find((element) => {
    return /solid/.test(getStyle(element).border ?? "");
  })!;
  assert.equal(getOpacity(mark), 1);
  const { border, outline } = getStyle(mark);
  return [border, outline].flatMap((line = "") => {
    const match = /^([\d.]+)px solid (#[\da-f]+)$/i.exec(line);
    return match && Number(match[1]) > 0 ? [match[2]] : [];
  });
}

test("the outline stands out on the white list in every theme, a white accent included", () => {
  THEME_ROWS.forEach(({ name: row, source }) => {
    const root = drawFrame({ plan: tour, frame: 279, source });
    const best = Math.max(
      ..._getOutlineColors(root).map((color) => {
        return _getRatio({ color, ground: LIST_COLOR });
      }),
    );
    assert.ok(best >= 3, `${row}: ${best}`);
  });
});

test("the footnote can be read on its field in every theme", () => {
  THEME_ROWS.forEach(({ name: row, source }) => {
    [
      { plan: entrances, frame: 60 },
      { plan: entrances, frame: 300 },
      { plan: entrances, frame: 440 },
      { plan: tour, frame: 160 },
      { plan: tour, frame: 340 },
    ].forEach(({ plan, frame }) => {
      const root = drawFrame({ plan, frame, source });
      const shell = Array.from(root.querySelectorAll("*")).find((element) => {
        const { background, color } = getStyle(element);
        return background && color;
      })!;
      const { color } = getStyle(findText({ root, text: FOOTNOTE })!);
      const ratio = _getRatio({ color, ground: getStyle(shell).background });
      assert.ok(ratio >= 4.5, `${row} f${frame}: ${ratio}`);
    });
  });
});

test("a footnote that reads keeps the theme's quiet color", () => {
  const { mutedForeground } = getTheme(makeSource()).semantic.color.scene;
  const root = drawFrame({ plan: entrances, frame: 60 });
  assert.equal(
    getStyle(findText({ root, text: FOOTNOTE })!).color,
    mutedForeground,
  );
});
