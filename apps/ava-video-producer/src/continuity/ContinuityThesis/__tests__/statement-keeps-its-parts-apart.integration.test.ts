/*
 * Statements at the limits of what an author may write and a theme may set:
 * no word lies on another or on a line, a line is drawn under every row of the
 * takeaway in reading order, and everything stays on its part of the stage.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import "./registerMarkHooks";
import assert from "node:assert/strict";
import test from "node:test";
import type { Copy } from "./thesisCases.fixtures";
import type { Ink, Row } from "./thesisInk.fixtures";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const {
  BUILT_IN_THEME_IDS,
  drawThesisMarkup,
  makeThesisScene,
  readStatements,
} = await import("./thesisStudy.fixtures");
const { getMarkInk, getOverlap } = await import("./thesisInk.fixtures");
const { COPIES, LONGEST, makeTheme, readFinished, THEMES, WILDEST } =
  await import("./thesisCases.fixtures");
const { TextContrast } =
  await import("../../../videoTheme/TextContrast/TextContrast");

/** Everything a statement paints, and the pairs that lie on each other. */
function _listCollisions({
  title,
  rows,
}: Readonly<{ title: Ink; rows: readonly Row[] }>): string[] {
  const inks = [
    title,
    ...rows.flatMap((row) => {
      return row.mark ? [row.ink, getMarkInk(row)] : [row.ink];
    }),
  ];
  return inks.flatMap((one, index) => {
    return inks.slice(index + 1).flatMap((other) => {
      const { x, y } = getOverlap({ one, other });
      return x > 0 && y > 0
        ? [`${one.name} on ${other.name}: ${x.toFixed(1)} by ${y.toFixed(1)}`]
        : [];
    });
  });
}

THEMES.forEach(({ name, themeId, patches }) => {
  COPIES.forEach((copy) => {
    test(`${copy.name} and its lines stay apart under ${name}`, () => {
      const scene = makeThesisScene({ ...copy, themeId, patches });
      readFinished(scene).forEach(({ title, rows }) => {
        assert.deepEqual(_listCollisions({ title, rows }), []);
        const { inset } = scene.theme.components.Thesis;
        rows.forEach((row) => {
          const line = row.mark ? getMarkInk(row) : row.ink;
          assert.ok(row.ink.right <= 1600 - Number(inset.x), row.name);
          assert.ok(line.bottom <= 840 - Number(inset.bottom), row.name);
          assert.ok(row.ink.top >= Number(inset.top) - 1, row.name);
        });
      });
    });
  });
});

test("no word of a long statement is lost", () => {
  COPIES.forEach(({ content, beat }) => {
    const scene = makeThesisScene({ content, beat });
    scene.plan.beats.forEach(({ content: drawn }, index) => {
      assert.ok(drawn.kind === "thesis");
      const words = readFinished(scene)[index].rows.map(({ text }) => {
        return text;
      });
      assert.equal(
        words.join("").replaceAll(" ", ""),
        [...drawn.lines, drawn.emphasis].join("").replaceAll(" ", ""),
      );
    });
  });
});

test("text that fits keeps the theme's size, and longer text gets smaller", () => {
  const read = (copy: Readonly<Copy>) => {
    const scene = makeThesisScene(copy);
    return readFinished(scene)[0].rows.map(({ fontSize }) => {
      return fontSize;
    });
  };
  const [study, long, four, longest] = COPIES.map(read);
  assert.deepEqual([...new Set(study)], [30, 63]);
  assert.deepEqual([...new Set(long)], [30, 63]);
  assert.deepEqual([...new Set(four)], [30, 63]);
  assert.ok(Math.max(...longest) < 63);
  assert.ok(Math.min(...longest) >= 18, `${Math.min(...longest)}`);
});

test("every row of a long takeaway gets its line, one after the other", () => {
  const scene = makeThesisScene({ content: { emphasis: LONGEST } });
  const read = (frame: number) => {
    const [statement] = readStatements(drawThesisMarkup({ scene, frame }));
    return statement.marks.map(({ progress }) => {
      return progress;
    });
  };
  const numRows = read(150).length;
  assert.ok(numRows === 2 || numRows === 3, `${numRows} rows`);
  const starts = Array.from({ length: 22 }, (_, index) => {
    const shares = read(95 + index);
    shares.slice(1).forEach((share, row) => {
      assert.ok(share === 0 || shares[row] === 1, `f${95 + index}: ${shares}`);
    });
    return shares.length;
  });
  assert.ok(new Set(starts).size > 1, "all rows start together");
  assert.deepEqual(read(116), Array(numRows).fill(1));
});

test("the roughest line strays no farther than it is thick", () => {
  [1, 2, 3, 4, 5, 6, 7, 8].forEach((seed) => {
    const { patches } = makeTheme({
      name: "the roughest line",
      semantic: { sketch: { annotation: { ...WILDEST, seed } } },
    });
    const scene = makeThesisScene({
      content: { emphasis: LONGEST },
      patches: [
        ...patches,
        { components: { Underline: { defaultProps: { seed } } } },
      ],
    });
    readFinished(scene)
      .flatMap(({ rows }) => {
        return rows;
      })
      .forEach((row) => {
        if (!row.mark) {
          return;
        }
        const { top, bottom } = getMarkInk(row);
        const { box, mark } = row;
        const middle = box.top + box.height + (mark.padding?.top ?? 0);
        const stray = Math.max(middle - top, bottom - middle);
        assert.equal(mark.seed, seed);
        assert.ok(stray <= 1.5 * mark.strokeWidth, `seed ${seed}: ${stray}`);
      });
  });
});

test("a line stands as thick as the letters above it", () => {
  // The upright of a lowercase "l", in shares of the type size.
  const uprights = { figtree: 0.095, figtreeStudio: 0.095, inter: 0.107 };
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const scene = makeThesisScene({ themeId });
    const { fontId } = scene.theme.semantic.text.stage.thesis;
    const { mark, fontSize } = readFinished(scene)[0].rows.at(-1)!;
    const upright = uprights[fontId as keyof typeof uprights] * fontSize;
    assert.ok(
      mark!.strokeWidth >= 0.75 * upright && mark!.strokeWidth <= upright,
      `${themeId}: ${mark!.strokeWidth} beside ${upright}`,
    );
  });
});

[
  { name: "the four built-in themes", color: undefined },
  { name: "a light ground", color: { ground: "#eef2f5", text: "#1b2733" } },
  {
    name: "a white accent on a light ground",
    color: { ground: "#eef2f5", text: "#1b2733", accent: "#ffffff" },
  },
  { name: "a clear accent", color: { accent: "#ffffff40" } },
].forEach(({ name, color }) => {
  test(`the line and the words can be seen with ${name}`, () => {
    BUILT_IN_THEME_IDS.forEach((themeId) => {
      const patches = color
        ? makeTheme({ name, semantic: { color } }).patches
        : [];
      const scene = makeThesisScene({ themeId, patches });
      const { ground } = scene.theme.semantic.color;
      const [statement] = readStatements(
        drawThesisMarkup({ scene, frame: 150 }),
      );
      const getContrast = (foreground: string) => {
        return TextContrast.getContrastRatioFromColors({
          foreground,
          background: ground,
        });
      };
      const [line] = statement.marks;
      assert.ok(getContrast(line.color) >= 3, `${themeId}: ${line.color}`);
      const contrasts = statement.rows.map((row) => {
        return getContrast(
          /(?:^|;)color:([^;]+)/.exec(row.getAttribute("style")!)![1],
        );
      });
      assert.ok(Math.min(...contrasts) >= 4.5, `${themeId}: ${contrasts}`);
      assert.ok(Math.max(...contrasts.slice(0, -1)) <= contrasts.at(-1)!);
    });
  });
});
