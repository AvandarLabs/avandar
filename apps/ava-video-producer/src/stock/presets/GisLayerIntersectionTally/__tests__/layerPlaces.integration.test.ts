import assert from "node:assert/strict";
import test from "node:test";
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
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getMarkupWithoutClips,
  LAYER_INPUTS,
  layerStage,
  TOTALS_THEME_NAMES,
  totalsStage,
} from "./layerStage";
import type { Input } from "../GisLayerIntersectionTally.schema";
import { valNotEq } from "@avandar/utils";

const { getTheme, paintThemes } = layerStage;
/** Not every font of these themes has the letters of the dense input. */
const NAMES = (
  Object.keys(LAYER_INPUTS) as Array<keyof typeof LAYER_INPUTS>
).filter(valNotEq("dense"));

function _draw(
  shot: Readonly<{ input: Input; frame: number; themeName?: string }>,
): string {
  return getMarkupWithoutClips(layerStage.draw(shot));
}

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
    return { id, box: getUnion(own)! };
  });
}

/** The words of a frame that stand in the round number badges, or do not. */
function _getBadgeWords(markup: string) {
  const ink = getPaintedInkFromMarkup(markup);
  const badges = _getBoxes({ ink, name: "data-badge" }).map(({ id, box }) => {
    const own = ink.filter(({ data }) => {
      return data["data-badge"] === id;
    });
    return { id, box, own };
  });
  return {
    badges,
    words: getWordsFromMarkup(markup),
  };
}

/** The empty corners of the box of two figures, which a ring may touch. */
const CORNER = 1.1;

/** How far from its middle a badge is free of its own outline or ring. */
function _getFreeRadius({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): number {
  const own = markup.split(`data-badge="${id}"`)[1].split("<text")[0];
  const rings = [...own.matchAll(/ r="([\d.]+)"[^>]*stroke-width="([\d.]+)"/g)];
  // A hand-drawn ring has no even radius to measure against.
  return Math.min(
    ...rings.map(([, radius, width]) => {
      return Number(radius) - Number(width) / 2;
    }),
  );
}

/** A badge number may touch the box of its own ring, but not the ring. */
function _listClashes({
  markup,
  themeName,
}: Readonly<{ markup: string; themeName: string }>): string[] {
  const { badges, words } = _getBadgeWords(markup);
  const numbers = badges.map(({ id, box }) => {
    const word = words.find((candidate) => {
      return isInside(candidate, box);
    })!;
    const center = (box.left + box.right) / 2;
    const middle = (box.top + box.bottom) / 2;
    const across = Math.max(center - word.left, word.right - center);
    const down = Math.max(middle - word.top, word.bottom - middle);
    const free = _getFreeRadius({ markup, id });
    const where = `${themeName} "${word.label}": ${across} ${down} ${free}`;
    assert.ok(across <= free + 0.01, where);
    assert.ok(Math.hypot(across, down) <= free + CORNER, where);
    return `"${word.label}" ${[word.left, word.top]
      .map((edge) => {
        return edge.toFixed(1);
      })
      .join(" ")}`;
  });
  return listWordClashes({ markup }).filter((clash) => {
    return !(
      clash.includes("runs into a line") &&
      numbers.some((number) => {
        return clash.startsWith(number);
      })
    );
  });
}

NAMES.forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [14, 60, 90, 120].forEach((frame) => {
        const markup = _draw({ frame, input: LAYER_INPUTS[name], themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(_listClashes({ markup, themeName }), [], where);
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 60, 90, 165].forEach((frame) => {
      const markup = _draw({ frame, input: LAYER_INPUTS.default, themeName });
      const where = `${themeName} f${frame}`;
      const { badges } = _getBadgeWords(markup);
      const isInBadge = ({ left, top }: { left: number; top: number }) => {
        return badges.some(({ box }) => {
          return isInside({ left, top, right: left, bottom: top }, box);
        });
      };
      const outside = listFaintWords({ markup, ground }).filter((word) => {
        return !isInBadge(word);
      });
      assert.deepEqual(outside, [], where);
      const fill = badges[0].own[0].color;
      // Round badges are no cards to the helper, so it gets their fill.
      const inside = listFaintWords({
        markup: markup.replace(/<rect[^>]*>(<\/rect>)?/g, ""),
        ground: fill,
      }).filter(isInBadge);
      assert.deepEqual(inside, [], where);
    });
  });
});

test("numbers on the map cover no home and no other number", () => {
  paintThemes.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input = LAYER_INPUTS[name];
      const ink = getPaintedInkFromMarkup(
        _draw({ frame: 120, input, themeName }),
      );
      const badges = _getBoxes({ ink, name: "data-household-marker" });
      const homes = _getBoxes({ ink, name: "data-map-household" });
      const where = `${name} ${themeName}`;
      assert.equal(badges.length, input.households.length, where);
      assert.equal(homes.length, input.households.length, where);
      badges.forEach(({ id, box }, index) => {
        const room = { left: 56, top: 140, right: 560, bottom: 500 };
        assert.ok(isInside(box, room), `${where} ${id} ${JSON.stringify(box)}`);
        badges.slice(index + 1).forEach((other) => {
          assert.ok(
            !isOverlapping(box, other.box),
            `${where} ${id} ${other.id}`,
          );
        });
        homes.forEach((home) => {
          assert.ok(!isOverlapping(box, home.box), `${where} ${id} ${home.id}`);
        });
      });
    });
  });
});

test("rings of neighboring rows stay apart", () => {
  paintThemes.forEach((themeName) => {
    const ink = getPaintedInkFromMarkup(
      _draw({ frame: 120, input: LAYER_INPUTS.denseLatin, themeName }),
    );
    const rings = _getBoxes({ ink, name: "data-home-row-ring" });
    assert.equal(rings.length, 12);
    rings.slice(1).forEach(({ box }, index) => {
      assert.ok(box.top >= rings[index].box.bottom, themeName);
    });
  });
});

test("homes that are not chosen are never stronger than the chosen ones", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(
      _draw({ frame: 120, input: LAYER_INPUTS.default, themeName }),
    );
    const getStrongest = (wanted: (ink: Ink) => boolean): number => {
      const [{ color: fill }] = ink.filter(({ data }) => {
        return data["data-badge-outline"] === "h1";
      });
      const lines = ink.filter((candidate) => {
        return wanted(candidate) && candidate.color !== fill;
      });
      const contrasts = lines.map(({ color, opacity }) => {
        return getPaintedContrast({ fill: color, opacity, ground });
      });
      assert.ok(contrasts.length > 0, themeName);
      return Math.max(...contrasts);
    };
    const ring = getStrongest(({ data }) => {
      return data["data-home-ring"] === "h2";
    });
    const quiet = getStrongest(({ data }) => {
      return data["data-badge-outline"] === "h1";
    });
    assert.ok(quiet <= ring + 0.01, `${themeName} ${quiet} ${ring}`);
    assert.ok(quiet > 1.15, `${themeName} ${quiet} can be seen`);
  });
});

test("large totals stay clear of the words and units around them", () => {
  TOTALS_THEME_NAMES.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input = LAYER_INPUTS[name];
      const markup = getMarkupWithoutClips(
        totalsStage.draw({ frame: 150, input, themeName }),
      );
      const where = `${name} ${themeName}`;
      assert.deepEqual(_listClashes({ markup, themeName }), [], where);
    });
    const markup = totalsStage.draw({
      frame: 150,
      input: LAYER_INPUTS.default,
      themeName,
    });
    const sizes = [
      ...markup.matchAll(/<text[^>]*aria-label="8"[^>]*font-size="([\d.]+)"/g),
    ].map(([, size]) => {
      return Number(size);
    });
    assert.ok(Math.max(...sizes) > 24, `${themeName} ${sizes.join(" ")}`);
  });
});

test("Classic keeps the type sizes of the graphic", () => {
  const markup = _draw({ frame: 120, input: LAYER_INPUTS.default });
  const getSize = (label: string): number => {
    const tag = markup.match(
      new RegExp(`<text[^>]*aria-label="${label}"[^>]*>`),
    );
    return Number(tag?.[0].match(/font-size="([\d.]+)"/)?.[1]);
  };
  assert.equal(getSize("Fictional schematic geography"), 16);
  assert.equal(getSize("Inside both layers"), 16);
  assert.equal(getSize("Demo exposure zone"), 14);
  assert.equal(getSize("Home A"), 12);
  assert.equal(getSize("8"), 24);
});

test("the hatch keeps clear of every home and of the line to its number", () => {
  paintThemes.forEach((themeName) => {
    const input = LAYER_INPUTS.difference;
    const markup = layerStage.draw({ frame: 120, input, themeName });
    const { ground } = getTheme(themeName).semantic.color;
    const [, inArea] =
      /data-result-geometry=.*?-hatch\)"[^>]*>(.*?)data-result-boundary/.exec(
        markup,
      )!;
    const homes = [...markup.matchAll(/<circle data-map-household[^>]*>/g)];
    assert.equal(homes.length, input.households.length, themeName);
    homes.forEach(([home]) => {
      const [, place] = / (cx="[^"]*" cy="[^"]*")/.exec(home)!;
      assert.ok(
        inArea.includes(`<circle ${place} r="6" fill="${ground}"`),
        `${themeName} ${place}`,
      );
    });
    const lines = inArea.split(`stroke="${ground}"`).length - 1;
    assert.ok(lines >= homes.length, `${themeName} ${lines}`);
  });
});
