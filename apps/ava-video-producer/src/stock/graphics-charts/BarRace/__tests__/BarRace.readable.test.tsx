import assert from "node:assert/strict";
import test from "node:test";
import { STOCK_THEME_EXTREMES } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import {
  BAR_RACE_INPUTS,
  getElementFromMarkup,
  renderBarRace,
} from "./barRaceMarkup";

/** What WCAG asks of text in the size of the values. */
const READABLE = 4.5;
/** What it asks of a mark or a line. */
const VISIBLE = 3;
/** The heading's badge, with the most a steady line may stray. */
const BADGE = { left: 748, right: 896, top: 44, bottom: 76, stray: 2.5 };

type BarColor = (typeof BAR_RACE_INPUTS)["default"]["bars"][number]["color"];

function _getContrast({
  element,
  attribute,
  ground,
}: Readonly<{
  element: Element | null | undefined;
  attribute: "fill" | "stroke";
  ground: string;
}>): number {
  const foreground = element?.getAttribute(attribute) ?? ground;
  return TextContrast.getContrastRatioFromColors({
    foreground,
    background: ground,
  });
}

/** Draws every bar but the first, which is always the accent, in one color. */
function _drawIn({
  color,
  themeId,
}: Readonly<{ color: string; themeId: string }>): Element {
  const input = {
    ...BAR_RACE_INPUTS.default,
    bars: BAR_RACE_INPUTS.default.bars.map((bar) => {
      return { ...bar, color: color as BarColor };
    }),
  };
  const extreme = { name: themeId, themeId, patches: [] };
  return getElementFromMarkup(renderBarRace({ frame: 84, input, extreme }));
}

["classic", "avandar", "figtree-studio", "inter-studio"].forEach((themeId) => {
  ["$color.ground", "$color.elevated", "#101820", "#102a43"].forEach(
    (color) => {
      test(`a ${color} bar can still be named and read under ${themeId}`, () => {
        const root = _drawIn({ color, themeId });
        const ground =
          root.querySelector("pattern [stroke]")?.getAttribute("stroke") ?? "";
        assert.match(ground, /^#/u);
        [1, 2, 3].forEach((index) => {
          const callout = root.querySelector(`[data-bar-callout="${index}"]`);
          const value = [...(callout?.querySelectorAll("[fill]") ?? [])]
            .filter((element) => {
              return element.getAttribute("fill") !== "none";
            })
            .at(-1);
          const text = _getContrast({
            element: value,
            attribute: "fill",
            ground,
          });
          assert.ok(text >= READABLE, `value ${index}: ${text}`);
          const line = root.querySelector(`[data-bar-leader="${index}"] line`);
          const mark = _getContrast({
            element: line,
            attribute: "stroke",
            ground,
          });
          assert.ok(mark >= VISIBLE, `line ${index}: ${mark}`);
        });
      });
    },
  );
});

test("a readable color is drawn as it was chosen", () => {
  const root = _drawIn({ color: "#8a6df0", themeId: "classic" });
  const callout = root.querySelector(`[data-bar-callout="1"]`);
  assert.equal(callout?.querySelectorAll(`[fill="#8a6df0"]`).length, 2);
});

test("a color that lets the ground through is not used for a value", () => {
  const faint = "#ffffff30";
  const extreme = {
    name: "faint-highlight",
    themeId: "classic",
    patches: [
      { other: { video: { semantic: { color: { highlight: faint } } } } },
    ],
  };
  const input = {
    ...BAR_RACE_INPUTS.default,
    bars: BAR_RACE_INPUTS.default.bars.map((bar) => {
      return { ...bar, color: "$color.highlight" as BarColor };
    }),
  };
  const root = getElementFromMarkup(
    renderBarRace({ frame: 84, input, extreme }),
  );
  const isPaintedFaint = (part: string): boolean => {
    return Boolean(root.querySelector(`${part} [fill="${faint}"]`));
  };
  assert.ok(isPaintedFaint(`[data-bar="1"]`));
  assert.ok(!isPaintedFaint(`[data-bar-callout="1"]`));
});

STOCK_THEME_EXTREMES.filter(({ name }) => {
  return /rough|wildest/u.test(name);
}).forEach((extreme) => {
  test(`the badge stays in its corner under ${extreme.name}`, () => {
    const root = getElementFromMarkup(renderBarRace({ frame: 41, extreme }));
    const badge = [...root.querySelectorAll("[data-rough-box]")].find((box) => {
      return !box.closest("[data-bar]");
    });
    const points = [...(badge?.querySelectorAll("path") ?? [])].flatMap(
      (path) => {
        return (path.getAttribute("d") ?? "")
          .split(/[A-Z,\s]+/u)
          .filter(Boolean)
          .map(Number);
      },
    );
    const [xs, ys] = [0, 1].map((axis) => {
      return points.filter((_, index) => {
        return index % 2 === axis;
      });
    });
    assert.ok(xs.length > 8);
    const { left, right, top, bottom, stray } = BADGE;
    assert.ok(Math.min(...xs) >= left - stray, `left ${Math.min(...xs)}`);
    assert.ok(Math.max(...xs) <= right + stray, `right ${Math.max(...xs)}`);
    assert.ok(Math.min(...ys) >= top - stray, `top ${Math.min(...ys)}`);
    assert.ok(Math.max(...ys) <= bottom + stray, `bottom ${Math.max(...ys)}`);
  });
});
