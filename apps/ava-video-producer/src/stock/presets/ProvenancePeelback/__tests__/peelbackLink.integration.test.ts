/** One link ties the claim to the passage and crosses nothing on its way. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getOverlap,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInk,
  getLineBoxes,
  getSelectedIndex,
  INPUT_NAMES,
  INPUTS,
  readFrame,
  themeNames,
  type InputName,
} from "./peelbackStage";

/** How far letters of 14 units hang under their baseline. */
const TAIL = 3;
const LINK = "data-citation-link";
const UNDERLINE = "data-citation-underline";
const PASSAGE_MARK = "data-passage-mark";
const HAS_EXCERPT = INPUT_NAMES.filter((name) => {
  return INPUTS[name].sources[getSelectedIndex(name)].excerpt.trim() !== "";
});

test("one link runs from the claim to the selected sheet at the underline", () => {
  HAS_EXCERPT.forEach((name) => {
    const { ink, claim, sheets } = readFrame({ name, frame: 99 });
    const sheet = sheets[getSelectedIndex(name)];
    const links = getInk({ ink, name: LINK });
    const lines = getInk({ ink, name: UNDERLINE });
    const marks = getInk({ ink, name: PASSAGE_MARK });
    [links, lines, marks].forEach(({ length }) => {
      assert.equal(length, 1, name);
    });
    const [{ left, right, top, bottom }] = links;
    assert.deepEqual([left, right], [claim.right, sheet.x], name);
    [lines, marks].forEach(([line]) => {
      assert.equal(line.top + line.bottom, top + bottom, name);
      assert.ok(line.left > sheet.x && line.right < sheet.x + 400, name);
    });
    assert.ok(marks[0].right < lines[0].left, `${name}: mark on the words`);
  });
});

test("without an excerpt the link ends at the heading or the sheet's edge", () => {
  const read = (name: InputName) => {
    const { ink, sheets, sourceTexts } = readFrame({ name, frame: 150 });
    const [link] = getInk({ ink, name: LINK });
    assert.equal(getInk({ ink, name: UNDERLINE }).length, 0, name);
    assert.equal(link.right, sheets[getSelectedIndex(name)].x, name);
    const marks = getInk({ ink, name: PASSAGE_MARK });
    return { middle: (link.top + link.bottom) / 2, marks, sourceTexts };
  };
  (["no excerpt", "blank excerpt"] as const).forEach((name) => {
    const { middle, marks, sourceTexts } = read(name);
    const [title] = sourceTexts.filter(({ label }) => {
      return label === INPUTS[name].sources[0].title;
    });
    assert.ok(middle > title.top && middle < title.bottom, name);
    assert.equal(marks.length, 1, name);
  });
  (["no title or excerpt", "minimum"] as const).forEach((name) => {
    assert.equal(read(name).marks.length, 0, name);
  });
});

themeNames.forEach((themeName) => {
  test(`the link crosses no border and no words under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      [60, 79, 92, 93.25, 99, 112, 123, 150].forEach((frame) => {
        const read = readFrame({ name, frame, themeName });
        const { ink, claim, sheets, claimTexts, sourceTexts } = read;
        const place = `${name} f${frame}`;
        getInk({ ink, name: LINK }).forEach((link) => {
          assert.ok(link.left >= claim.right - 2, `${place}: in the claim`);
          const edge = sheets[getSelectedIndex(name)].x;
          assert.ok(link.right <= edge + 2, `${place}: past the border`);
          [...claimTexts, ...sourceTexts].forEach((text) => {
            assert.equal(getOverlap(link, text), undefined, place);
          });
        });
        const ownMarks = [PASSAGE_MARK, UNDERLINE].flatMap((data) => {
          return getInk({ ink, name: data });
        });
        // A hand-drawn line may touch what hangs under the letters.
        const slack = /rough|wildest/.test(themeName) ? TAIL : 0;
        ownMarks.forEach((mark) => {
          sourceTexts.flatMap(getLineBoxes).forEach((line) => {
            const letters = { ...line, bottom: line.bottom - slack };
            assert.equal(getOverlap(mark, letters), undefined, place);
          });
        });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`a heading on two lines stays clear of what follows it under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      const { sourceTexts, claimTexts } = readFrame({
        name,
        frame: 150,
        themeName,
      });
      INPUTS[name].sources.forEach(({ title, locator }, source) => {
        const own = sourceTexts.filter((text) => {
          return text.source === source;
        });
        const [heading] = own.filter(({ label }) => {
          return label === title;
        });
        const [place] = own.filter(({ label, fontSize }) => {
          return label === locator && fontSize === 12;
        });
        assert.ok(
          !heading || !place || !isOverlapping(heading, place),
          `${name}: ${title}`,
        );
      });
      const [label, words] = claimTexts;
      assert.ok(!isOverlapping(label, words), `${name}: the claim`);
    });
  });
});
