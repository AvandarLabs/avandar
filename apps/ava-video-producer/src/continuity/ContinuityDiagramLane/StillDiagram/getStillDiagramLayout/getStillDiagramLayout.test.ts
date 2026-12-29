import assert from "node:assert/strict";
import test from "node:test";
import { StageTheme } from "../../../../scenes/StageTheme/StageTheme";
import { makeResolvedVideoThemeFromLibrary } from "../../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStillDiagramLayout } from "./getStillDiagramLayout";

const role =
  StageTheme.getClassicStageTheme().semantic.text.stage.floatingLabel;
const CARD = {
  card: { width: 842, height: 250 },
  padding: { x: 18, y: 12 },
  gap: 12,
};
const INNER_WIDTH = 806;
/** What a label leaves of the inner height with its largest share and gap. */
const LEAST_PICTURE_HEIGHT = 0.7 * 226 - 12;
const LABELS = {
  short: "Sum adds the available kit counts.",
  sentence: "one rule for many visits ".repeat(5).trim().slice(0, 120),
  wide: "W".repeat(120),
  signs: "@ ".repeat(60).trim(),
  foreign: "\u6848\u4f8b".repeat(60),
};

test("a short label keeps the theme's size on one line", () => {
  const { label } = getStillDiagramLayout({
    ...CARD,
    label: LABELS.short,
    role,
  });
  assert.deepEqual(label.lines, [LABELS.short]);
  assert.equal(label.fontSize, role.fontSize);
});

["classic", "figtree-studio"].forEach((themeId) => {
  test(`letter spacing counts toward a line's width in ${themeId}`, () => {
    const { semantic } = makeResolvedVideoThemeFromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    });
    const read = (letterSpacing?: number) => {
      const type = {
        ...semantic.text.stage.floatingLabel,
        fontSize: 40,
        letterSpacing,
      };
      return getStillDiagramLayout({ ...CARD, label: LABELS.short, role: type })
        .label;
    };
    assert.deepEqual(read().lines, [LABELS.short]);
    assert.equal(read().fontSize, 40);
    const wide = read(0.4);
    assert.ok(wide.lines.length > 1 || wide.fontSize < 30);
  });
});

test("a word too long for a line is broken at a size that still reads", () => {
  const { label } = getStillDiagramLayout({
    ...CARD,
    label: LABELS.wide,
    role,
  });
  assert.ok(label.fontSize >= 12);
  assert.ok(label.lines.length > 1);
});

Object.entries(LABELS).forEach(([name, words]) => {
  [23, 40, 96].forEach((fontSize) => {
    [undefined, 0.125, 0.4].forEach((letterSpacing) => {
      [0.8, 1.25, 3.5].forEach((lineHeight) => {
        const type = `${fontSize} px, ${letterSpacing ?? 0}em, line ${lineHeight}`;
        test(`a ${name} label stays above its picture at ${type}`, () => {
          const { label, picture } = getStillDiagramLayout({
            ...CARD,
            label: words,
            role: { ...role, fontSize, letterSpacing, lineHeight },
          });
          const joined = label.lines.join("").replace(/\s/g, "");
          assert.equal(joined, words.replace(/\s/g, ""));
          assert.ok(label.lineHeight >= 1, "lines run into each other");
          const bottom =
            CARD.padding.y +
            label.lines.length * label.fontSize * label.lineHeight;
          assert.ok(bottom + CARD.gap <= picture.y + 1e-9);
          assert.ok(picture.height >= LEAST_PICTURE_HEIGHT);
          assert.equal(picture.width, INNER_WIDTH);
          assert.ok(
            Math.abs(picture.y + picture.height - (250 - CARD.padding.y)) <
              1e-9,
          );
          label.lines.forEach((line) => {
            // Classic's estimate: at least 0.3 of the size for a character.
            const least =
              Array.from(line).length * (0.3 + (letterSpacing ?? 0));
            assert.ok(least * label.fontSize <= INNER_WIDTH, line);
          });
        });
      });
    });
  });
});

/** A card as low as the room under an open menu. */
const LOW_CARD = { ...CARD, card: { width: 884, height: 178 } };

Object.entries(LABELS).forEach(([name, words]) => {
  [23, 96].forEach((fontSize) => {
    [undefined, 0.4].forEach((letterSpacing) => {
      const type = `${fontSize} px, ${letterSpacing ?? 0}em`;
      test(`a ${name} label stays left of its picture at ${type}`, () => {
        const { label, picture } = getStillDiagramLayout({
          ...LOW_CARD,
          label: words,
          labelSide: "left",
          role: { ...role, fontSize, letterSpacing },
        });
        assert.equal(
          label.lines.join("").replace(/\s/g, ""),
          words.replace(/\s/g, ""),
        );
        assert.equal(label.x, CARD.padding.x);
        assert.ok(label.x + label.width + CARD.gap <= picture.x + 1e-9);
        assert.ok(Math.abs(picture.x + picture.width - 866) < 1e-9);
        // The picture keeps the whole height, which is what it is for.
        assert.equal(picture.y, CARD.padding.y);
        assert.equal(picture.height, 154);
        const height = label.lines.length * label.fontSize * label.lineHeight;
        assert.ok(height <= 154);
        label.lines.forEach((line) => {
          const least = Array.from(line).length * (0.3 + (letterSpacing ?? 0));
          assert.ok(least * label.fontSize <= label.width, line);
        });
      });
    });
  });
});
