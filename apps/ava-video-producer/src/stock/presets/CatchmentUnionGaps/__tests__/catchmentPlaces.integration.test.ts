import assert from "node:assert/strict";
import test from "node:test";
import { getCardColorFromTheme } from "../../../primitives/useQuietLineColor/__tests__/getCardColorFromTheme";
import { getRefusedFieldsFromRequest } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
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
import { fixtures } from "../CatchmentUnionGaps.fixtures";
import {
  CATCHMENT_INPUTS,
  catchmentStage,
  getMarkupWithoutMask,
  TOTALS_THEME_NAMES,
  totalsStage,
} from "./catchmentStage";
import type { Input } from "../CatchmentUnionGaps.schema";

const { getTheme, paintThemes } = catchmentStage;
type Shot = Readonly<{ input: Input; frame: number; themeName?: string }>;
const NAMES = Object.keys(CATCHMENT_INPUTS) as Array<
  keyof typeof CATCHMENT_INPUTS
>;

function draw(shot: Shot): string {
  return getMarkupWithoutMask(catchmentStage.draw(shot));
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
      [30, 50, 80, 120].forEach((frame) => {
        const markup = draw({
          frame,
          input: CATCHMENT_INPUTS[name],
          themeName,
        });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(_listClashes({ markup, themeName }), [], where);
      });
    });
  });
});

test("large totals stay clear of the words and units around them", () => {
  TOTALS_THEME_NAMES.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input = CATCHMENT_INPUTS[name];
      const markup = getMarkupWithoutMask(
        totalsStage.draw({ frame: 150, input, themeName }),
      );
      const where = `${name} ${themeName}`;
      assert.deepEqual(_listClashes({ markup, themeName }), [], where);
    });
    const markup = totalsStage.draw({
      frame: 150,
      input: CATCHMENT_INPUTS.default,
      themeName,
    });
    const sizes = [
      ...markup.matchAll(/<text[^>]*aria-label="4"[^>]*font-size="([\d.]+)"/g),
    ].map(([, size]) => {
      return Number(size);
    });
    assert.ok(Math.max(...sizes) > 24, `${themeName} ${sizes.join(" ")}`);
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [30, 50, 90, 165].forEach((frame) => {
      const markup = draw({
        frame,
        input: CATCHMENT_INPUTS.default,
        themeName,
      });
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

test("numbers with their rings cover no home and no other number", () => {
  paintThemes.forEach((themeName) => {
    NAMES.flatMap((name) => {
      return [50, 120].map((frame) => {
        return { name, frame };
      });
    }).forEach(({ name, frame }) => {
      const input = CATCHMENT_INPUTS[name];
      const ink = getPaintedInkFromMarkup(draw({ frame, input, themeName }));
      const badges = _getBoxes({ ink, name: "data-map-home" });
      const homes = _getBoxes({ ink, name: "data-home-anchor" });
      const where = `${name} ${themeName} f${frame}`;
      assert.equal(badges.length, input.households.length, where);
      assert.equal(homes.length, input.households.length, where);
      badges.forEach(({ id, box }, index) => {
        const room = { left: 58, top: 148, right: 562, bottom: 452 };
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

test("marks of neighboring rows stay apart", () => {
  paintThemes.forEach((themeName) => {
    [CATCHMENT_INPUTS.dense, CATCHMENT_INPUTS.scattered].forEach((input) => {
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

test("the two rings around a number stay apart from each other and from it", () => {
  paintThemes.forEach((themeName) => {
    const markup = draw({
      frame: 60,
      input: CATCHMENT_INPUTS.default,
      themeName,
    });
    const rings = [
      ...markup.matchAll(
        / r="(11|13\.75|16\.75)"[^>]*stroke-width="([\d.]+)"/g,
      ),
    ].map(([, radius, width]) => {
      return [Number(radius), Number(width) / 2];
    });
    const widest = [11, 13.75, 16.75].map((radius) => {
      const halves = rings.flatMap(([own, half]) => {
        return own === radius ? [half] : [];
      });
      return Math.max(0, ...halves);
    });
    assert.ok(11 + widest[0] <= 13.75 - widest[1] + 1e-6, themeName);
    assert.ok(13.75 + widest[1] < 16.75 - widest[2], themeName);
  });
});

test("inner outlines and quiet numbers are never stronger than the outer edge", () => {
  INK_THEMES.forEach((themeName) => {
    const ground = getCardColorFromTheme(getTheme(themeName));
    const markup = draw({
      frame: 165,
      input: CATCHMENT_INPUTS.default,
      themeName,
    });
    const ink = getPaintedInkFromMarkup(markup);
    const getStrongest = (name: string): number => {
      const contrasts = ink.flatMap(({ data, color, opacity }) => {
        return data[name] === undefined
          ? []
          : [getPaintedContrast({ fill: color, opacity, ground })];
      });
      assert.ok(contrasts.length > 0, themeName);
      return Math.max(...contrasts);
    };
    const [, fill] = markup.match(/flood-color="([^"]+)"/i)!;
    const edge = getPaintedContrast({ fill, opacity: 1, ground });
    const inner = getStrongest("data-inner-outline");
    assert.ok(inner <= edge + 0.01, `${themeName} ${inner} ${edge}`);
    assert.ok(inner > 1.15, `${themeName} ${inner} can be seen`);
  });
});

test("Classic keeps the type sizes of the graphic", () => {
  const markup = draw({ frame: 120, input: CATCHMENT_INPUTS.default });
  const getSize = (label: string): number => {
    const tag = markup.match(
      new RegExp(`<text[^>]*aria-label="${label}"[^>]*>`),
    );
    return Number(tag?.[0].match(/font-size="([\d.]+)"/)?.[1]);
  };
  assert.equal(getSize("Fictional schematic catchments"), 18);
  assert.equal(getSize("Service A footprint"), 12);
  assert.equal(getSize("Home A"), 12);
  assert.equal(getSize("Outside every footprint"), 12);
  assert.equal(getSize("households"), 12);
});

test("the dense fixture is drawn whole and clear under both studio themes", () => {
  const { input } = fixtures.find(({ id }) => {
    return id === "dense";
  })!;
  ["figtree-studio", "inter-studio"].forEach((themeName) => {
    const refused = getRefusedFieldsFromRequest({
      request: { preset: "catchment-union-gaps", schemaVersion: 1, input },
      themeId: themeName,
    });
    assert.deepEqual(refused.slotIds, [], themeName);
    [14, 50, 80, 120].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(_listClashes({ markup, themeName }), [], where);
      const labels = getWordsFromMarkup(getMarkupWithoutMask(markup)).map(
        ({ label }) => {
          return label;
        },
      );
      input.households.forEach(({ label }, index) => {
        assert.ok(labels.includes(label), `${where} ${label}`);
        const numbers = labels.filter((text) => {
          return text === String(index + 1);
        });
        // On the map and in the list. A total may show the same figure.
        assert.ok(numbers.length >= 2, `${where} ${index + 1}`);
      });
    });
  });
});
