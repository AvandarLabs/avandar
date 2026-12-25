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
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SAMPLE_INPUTS, sampleStage } from "./sampleStage";

const { draw, getTheme, paintThemes } = sampleStage;
const NAMES = Object.keys(SAMPLE_INPUTS) as Array<keyof typeof SAMPLE_INPUTS>;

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
      [14, 50, 80, 120].forEach((frame) => {
        const markup = draw({ frame, input: SAMPLE_INPUTS[name], themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(_listClashes({ markup, themeName }), [], where);
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 50, 90, 165].forEach((frame) => {
      const markup = draw({ frame, input: SAMPLE_INPUTS.default, themeName });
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

test("numbers with their rings cover no site and no other number", () => {
  paintThemes.forEach((themeName) => {
    NAMES.flatMap((name) => {
      return [50, 120].map((frame) => {
        return { name, frame };
      });
    }).forEach(({ name, frame }) => {
      const input = SAMPLE_INPUTS[name];
      const ink = getPaintedInkFromMarkup(draw({ frame, input, themeName }));
      const badges = _getBoxes({ ink, name: "data-map-site" });
      const anchors = _getBoxes({ ink, name: "data-site-anchor" });
      const where = `${name} ${themeName} f${frame}`;
      assert.equal(badges.length, input.sites.length, where);
      badges.forEach(({ id, box }, index) => {
        const room = { left: 58, top: 158, right: 562, bottom: 452 };
        assert.ok(isInside(box, room), `${where} ${id} ${JSON.stringify(box)}`);
        badges.slice(index + 1).forEach((other) => {
          assert.ok(
            !isOverlapping(box, other.box),
            `${where} ${id} ${other.id}`,
          );
        });
        anchors.forEach((anchor) => {
          assert.ok(
            !isOverlapping(box, anchor.box),
            `${where} ${id} ${anchor.id}`,
          );
        });
      });
    });
  });
});

test("marks of neighboring rows stay apart", () => {
  paintThemes.forEach((themeName) => {
    [SAMPLE_INPUTS.dense, SAMPLE_INPUTS.scattered].forEach((input) => {
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 120, input, themeName }),
      );
      const rows = _getBoxes({ ink, name: "data-badge" }).filter(({ id }) => {
        return id.startsWith("list-");
      });
      assert.equal(rows.length, 12);
      rows.slice(1).forEach(({ box }, index) => {
        assert.ok(box.top >= rows[index].box.bottom, themeName);
      });
    });
  });
});

test("borders, textures and quiet numbers are never stronger than a ring", () => {
  INK_THEMES.forEach((themeName) => {
    const ground = getCardColorFromTheme(getTheme(themeName));
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 44, input: SAMPLE_INPUTS.default, themeName }),
    );
    const getStrongest = (name: string): number => {
      const contrasts = ink.flatMap(({ data, color, opacity }) => {
        return data[name] === "w"
          ? [getPaintedContrast({ fill: color, opacity, ground })]
          : [];
      });
      assert.ok(contrasts.length > 0, `${themeName} ${name}`);
      return Math.max(...contrasts);
    };
    const [, accent] = draw({
      frame: 44,
      input: SAMPLE_INPUTS.default,
      themeName,
    }).match(/data-site-ring="a".*?stroke="([^"]+)"/)!;
    const ring = getPaintedContrast({ fill: accent, opacity: 1, ground });
    ["data-stratum-boundary", "data-active-stratum"].forEach((name) => {
      const border = getStrongest(name);
      assert.ok(border <= Math.max(ring, 1.5) + 0.01, `${themeName} ${name}`);
      assert.ok(border > 1.15, `${themeName} ${name} can be seen`);
    });
  });
});

test("Classic keeps the type sizes of the graphic", () => {
  const markup = draw({ frame: 120, input: SAMPLE_INPUTS.default });
  const getSize = (label: string): number => {
    const tag = markup.match(
      new RegExp(`<text[^>]*aria-label="${label}"[^>]*>`),
    );
    return Number(tag?.[0].match(/font-size="([\d.]+)"/)?.[1]);
  };
  assert.equal(getSize("Fictional schematic sampling plan"), 18);
  assert.equal(getSize("West stratum"), 12);
  assert.equal(getSize("1 / 3"), 20);
  assert.equal(getSize("Site A"), 12);
  assert.equal(getSize("Eligible sites"), 12);
});

test("a site keeps clear of the texture around it", () => {
  paintThemes.forEach((themeName) => {
    const markup = draw({
      frame: 150,
      input: SAMPLE_INPUTS.default,
      themeName,
    });
    const surface = getTheme(themeName).semantic.color.surface;
    const circles = [...markup.matchAll(/<circle[^>]*>/g)].map(([circle]) => {
      return circle;
    });
    const anchors = circles.filter((circle) => {
      return circle.includes("data-site-anchor=");
    });
    assert.equal(anchors.length, SAMPLE_INPUTS.default.sites.length);
    anchors.forEach((anchor) => {
      const [, place, radius] = / (cx=.*?) r="([\d.]+)"/.exec(anchor)!;
      const isClear = circles.some((circle) => {
        const under = / r="([\d.]+)" fill="([^"]*)"/.exec(circle);
        return (
          circle.includes(place) &&
          under?.[2] === surface &&
          Number(under[1]) >= Number(radius) + 2
        );
      });
      assert.ok(isClear, themeName);
    });
  });
});

test("more than half of every texture stays open", () => {
  paintThemes.forEach((themeName) => {
    const markup = draw({
      frame: 150,
      input: SAMPLE_INPUTS.default,
      themeName,
    });
    const tiles = [
      ...markup.matchAll(/<pattern[^>]* width="(\d+)".*?<\/pattern>/g),
    ];
    assert.equal(tiles.length, 4);
    tiles.forEach(([pattern, side]) => {
      const width = Number(/stroke-width="([\d.]+)"/.exec(pattern)![1]);
      assert.ok(width * Math.SQRT2 * 2 <= Number(side), themeName);
    });
  });
});
