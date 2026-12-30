import assert from "node:assert/strict";
import test from "node:test";
import { getCardColorFromTheme } from "../../../primitives/useQuietLineColor/__tests__/getCardColorFromTheme";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SETBACK_INPUTS, setbackStage } from "./setbackStage";

const { draw, getTheme, paintThemes } = setbackStage;
const NAMES = Object.keys(SETBACK_INPUTS) as Array<keyof typeof SETBACK_INPUTS>;
/** What the lines of the map and the building carry. */
const LINES = [
  "data-original-parcel",
  "data-envelope",
  "data-dimension-ticks",
  "data-structure-outline",
  "data-structure-footprint",
];
const CARD = { left: 40, top: 124, right: 432, bottom: 516 };

/** What each value of a `data-*` name paints, as one box. */
function _getBoxes({
  ink,
  name,
}: Readonly<{ ink: readonly Ink[]; name: string }>) {
  const ids = ink.flatMap(({ data }) => {
    return data[name] === undefined ? [] : [data[name]];
  });
  return [...new Set(ids)].map((id) => {
    const own = ink.filter(({ data }) => {
      return data[name] === id;
    });
    return { id, own, box: getUnion(own)! };
  });
}

/** How far apart two boxes are, or 0 if they touch. */
function _getGap([one, other]: readonly [Box, Box]): number {
  return Math.hypot(
    Math.max(0, one.left - other.right, other.left - one.right),
    Math.max(0, one.top - other.bottom, other.top - one.bottom),
  );
}

NAMES.forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [14, 60, 95, 123].forEach((frame) => {
        const markup = draw({ frame, input: SETBACK_INPUTS[name], themeName });
        const badges = _getBoxes({
          ink: getPaintedInkFromMarkup(markup),
          name: "data-badge",
        });
        const numbers = getWordsFromMarkup(markup).flatMap((word) => {
          return badges.some(({ box }) => {
            return isInside(word, box);
          })
            ? [`"${word.label}" ${word.left.toFixed(1)} ${word.top.toFixed(1)}`]
            : [];
        });
        // A number stands inside the box of its own circle.
        const clashes = listWordClashes({ markup }).filter((clash) => {
          return !(
            clash.includes("runs into a line") &&
            numbers.some((number) => {
              return clash.startsWith(number);
            })
          );
        });
        assert.deepEqual(clashes, [], `${name} ${themeName} f${frame}`);
        assert.equal(numbers.length, badges.length);
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 60, 165].forEach((frame) => {
      const input = SETBACK_INPUTS.emptyWithSizes;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      const badges = _getBoxes({
        ink: getPaintedInkFromMarkup(markup),
        name: "data-badge",
      });
      const isInBadge = ({ left, top }: { left: number; top: number }) => {
        return badges.some(({ box }) => {
          return isInside({ left, top, right: left, bottom: top }, box);
        });
      };
      const outside = listFaintWords({ markup, ground }).filter((word) => {
        return !isInBadge(word);
      });
      assert.deepEqual(outside, [], where);
      // Round badges are no cards to the helper, so it gets their fill.
      const inside = listFaintWords({
        markup: markup.replace(/<rect[^>]*>(<\/rect>)?/g, ""),
        ground: badges[0].own[0].color,
      }).filter(isInBadge);
      assert.deepEqual(inside, [], where);
    });
  });
});

test("the number of a plot stands beside it, clear of every plot and closest to its own", () => {
  paintThemes.forEach((themeName) => {
    const roomy = NAMES.filter((name) => {
      return name !== "slit";
    });
    roomy.forEach((name) => {
      const input = SETBACK_INPUTS[name];
      const markup = draw({ frame: 123, input, themeName });
      const ink = getPaintedInkFromMarkup(markup);
      const plots = _getBoxes({ ink, name: "data-original-parcel" });
      const badges = _getBoxes({ ink, name: "data-badge" }).filter(({ id }) => {
        return id.startsWith("map-");
      });
      const where = `${name} ${themeName}`;
      assert.equal(badges.length, input.parcels.length, where);
      badges.forEach(({ id, box }, index) => {
        assert.ok(isInside(box, CARD), `${where} ${id}`);
        const own = plots.find((plot) => {
          return `map-${plot.id}` === id;
        })!;
        plots.forEach((plot) => {
          assert.ok(!isOverlapping(box, plot.box), `${where} ${id} ${plot.id}`);
          assert.ok(
            plot === own ||
              _getGap([box, plot.box]) > _getGap([box, own.box]) + 1.5,
            `${where} ${id} belongs to its plot`,
          );
        });
        badges.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(box, other.box), `${where} ${id}`);
        });
      });
    });
  });
});

/** The lines of a frame that cross the number of a plot on the map. */
function _listStruckNumbers(shot: Parameters<typeof draw>[0]): string[] {
  const ink = getPaintedInkFromMarkup(draw(shot));
  const lines = ink.map((part, order) => {
    const { data } = part;
    const name = LINES.find((line) => {
      return data[line] !== undefined;
    });
    return { ...part, order, name };
  });
  return _getBoxes({ ink, name: "data-badge" }).flatMap(({ id, own, box }) => {
    const isOnMap = id.startsWith("map-");
    // Everything painted before a number lies under its opaque circle.
    const last = ink.lastIndexOf(own[own.length - 1]);
    return lines.flatMap(({ name, order, ...line }) => {
      const isNear = shot.input === SETBACK_INPUTS.slit && order < last;
      return isOnMap && name && !isNear && isOverlapping(line, box)
        ? [`f${shot.frame} ${id} ${name}`]
        : [];
    });
  });
}

test("no line crosses the number of a plot on any frame", () => {
  NAMES.forEach((name) => {
    const input = SETBACK_INPUTS[name];
    // Lines move only from frame 39 to 75.
    const frames = [
      12,
      24,
      ...getQuarterFrames({ from: 38, to: 76 }),
      103,
      125,
    ];
    const struck = frames.flatMap((frame) => {
      return _listStruckNumbers({ frame, input });
    });
    assert.deepEqual(struck, [], name);
    paintThemes.forEach((themeName) => {
      const inTheme = [14, 41, 50, 75, 123].flatMap((frame) => {
        return _listStruckNumbers({ frame, input, themeName });
      });
      assert.deepEqual(inTheme, [], `${name} ${themeName}`);
    });
  });
});

test("the building stays inside the inner line, an exact fit too", () => {
  paintThemes.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input = SETBACK_INPUTS[name];
      [104, 110, 123].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const ink = getPaintedInkFromMarkup(markup);
        const lines = [
          ..._getBoxes({ ink, name: "data-envelope" }),
          ..._getBoxes({ ink, name: "data-original-parcel" }),
        ];
        const { parcelId } = input.placement;
        const around = lines.find(({ id }) => {
          return id === parcelId;
        })!;
        const [outline] = _getBoxes({ ink, name: "data-structure-outline" });
        const where = `${name} ${themeName} f${frame}`;
        assert.ok(isInside(outline.box, around.box), where);
        const order = ["data-structure-outline=", "data-envelope="].map(
          (part) => {
            return markup.indexOf(part);
          },
        );
        const hasInnerLine = input.setback > 0;
        assert.equal(order[1] !== -1, hasInnerLine, where);
        assert.ok(!hasInnerLine || order[0] < order[1], `${where} order`);
      });
    });
  });
});

test("everything on the map stays on its card", () => {
  paintThemes.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input = SETBACK_INPUTS[name];
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 60, input, themeName }),
      );
      const drawn = ink.filter(({ data }) => {
        return [
          "data-original-parcel",
          "data-envelope",
          "data-dimension-ticks",
        ].some((part) => {
          return data[part] !== undefined;
        });
      });
      assert.ok(drawn.length >= input.parcels.length);
      drawn.forEach((part) => {
        assert.ok(isInside(part, CARD), `${name} ${themeName}`);
      });
    });
  });
});

test("outlines and hatch are never stronger than the building", () => {
  INK_THEMES.forEach((themeName) => {
    const ground = getCardColorFromTheme(getTheme(themeName));
    const markup = draw({
      frame: 123,
      input: SETBACK_INPUTS.default,
      themeName,
    });
    const ink = getPaintedInkFromMarkup(markup);
    const getStrongest = (name: string): number => {
      const [{ own }] = _getBoxes({ ink, name });
      return Math.max(
        ...own.map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    const building = getStrongest("data-structure-footprint");
    const outline = getStrongest("data-original-parcel");
    assert.ok(outline <= Math.max(building, 1.5) + 0.01, themeName);
    assert.ok(outline > 1.15, `${themeName} can be seen`);
    const [, stroke, opacity] =
      /<pattern.*?stroke="([^"]*)".*?stroke-opacity="([^"]*)"/.exec(markup)!;
    const hatch = getPaintedContrast({
      fill: stroke,
      opacity: Number(opacity),
      ground,
    });
    assert.ok(hatch <= outline + 0.01, `${themeName} ${hatch} ${outline}`);
  });
});

test("Classic keeps the type sizes of the graphic", () => {
  const markup = draw({ frame: 123, input: SETBACK_INPUTS.default });
  const getSize = (label: string): number => {
    const tag = markup.match(
      new RegExp(`<text[^>]*aria-label="${label}"[^>]*>`),
    );
    return Number(tag?.[0].match(/font-size="([\d.]+)"/)?.[1]);
  };
  assert.equal(getSize("Fictional siting geometry only"), 18);
  assert.equal(getSize("4"), 16);
  assert.equal(getSize("Plot A"), 12);
  assert.equal(getSize("27 × 52"), 12);
  assert.equal(getSize("Demo service kiosk"), 12);
});
