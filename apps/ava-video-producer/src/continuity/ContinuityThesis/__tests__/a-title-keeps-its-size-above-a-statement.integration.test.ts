/*
 * The title over a settled statement, wherever a theme puts the two: it keeps
 * its size while there is room, can be read when it gets smaller, and is told
 * apart from the statement, which stays the larger of the two.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerMarkHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import type { Copy, Theme } from "./thesisCases.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const {
  BUILT_IN_THEME_IDS,
  drawThesisMarkup,
  makeThesisScene,
  readStatements,
} = await import("./thesisStudy.fixtures");
const { readHeadingSizes, readRows } = await import("./thesisInk.fixtures");
const { COPIES, PLACE_THEMES, readFinished, THEMES } =
  await import("./thesisCases.fixtures");

PLACE_THEMES.forEach(({ name, patches }) => {
  const readSizes = (copy: Readonly<Copy>) => {
    const scene = makeThesisScene({ ...copy, patches });
    return [190, 400].map((frame) => {
      const [statement] = readStatements(drawThesisMarkup({ scene, frame }));
      return readHeadingSizes({ scene, statement });
    });
  };

  test(`a title with room around it keeps its size under ${name}`, () => {
    COPIES.filter(({ beat }) => {
      return !beat;
    }).forEach((copy) => {
      assert.deepEqual(readSizes(copy), Array(2).fill([48, 25]), copy.name);
    });
  });

  test(`the longest title can still be read under ${name}`, () => {
    COPIES.forEach((copy) => {
      readSizes(copy).forEach(([title, subtitle]) => {
        assert.ok(title >= 36, `${copy.name}: title at ${title}`);
        assert.ok(subtitle >= 18, `${copy.name}: subtitle at ${subtitle}`);
      });
    });
  });
});

THEMES.forEach(({ name, themeId, patches }) => {
  test(`the takeaway stays the largest text under ${name}`, () => {
    const scene = makeThesisScene({ themeId, patches });
    const [statement] = readStatements(drawThesisMarkup({ scene, frame: 190 }));
    const rows = readRows({ scene, statement, leads: true });
    const others = [
      ...readHeadingSizes({ scene, statement }),
      ...rows.slice(0, 2).map(prop("fontSize")),
    ];
    assert.ok(
      rows.at(-1)!.fontSize >= Math.max(...others),
      `${rows.at(-1)!.fontSize} below ${others}`,
    );
  });
});

[
  ...PLACE_THEMES,
  ...BUILT_IN_THEME_IDS.map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
].forEach(({ name, ...theme }: Readonly<Theme>) => {
  test(`a subtitle is told apart from the statement under ${name}`, () => {
    COPIES.forEach((copy) => {
      const scene = makeThesisScene({ ...copy, ...theme });
      const [statement] = readStatements(
        drawThesisMarkup({ scene, frame: 190 }),
      );
      const [, subtitle] = readHeadingSizes({ scene, statement });
      const [{ title, rows }] = readFinished(scene);
      const gap = rows[0].ink.top - title.bottom;
      assert.ok(gap >= 0.9 * subtitle, `${copy.name}: ${gap}`);
    });
  });
});

PLACE_THEMES.forEach(({ name, patches }) => {
  test(`a short statement is centered in its own area under ${name}`, () => {
    const scene = makeThesisScene({ patches });
    const { top, bottom } = scene.theme.components.Thesis.inset;
    readFinished(scene).forEach(({ rows }) => {
      const [first, last] = [rows[0].box, rows.at(-1)!.box];
      const middle = (first.top + last.top + last.height) / 2;
      const expected = (Number(top) + 840 - Number(bottom)) / 2;
      assert.ok(Math.abs(middle - expected) < 0.5, `${middle}, ${expected}`);
    });
  });
});
