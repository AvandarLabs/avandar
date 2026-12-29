/** What the readers keep of one drawing must not leak into another. */
import assert from "node:assert/strict";
import test from "node:test";
import { getPaintedInkFromMarkup } from "../../../src/stock/presets/PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SvgPaintAssertions } from "./SvgPaintAssertions";

const LABEL =
  '<text x="10" y="40" font-size="20"><tspan x="10">Same</tspan></text>';

test("a label that did not change is read where its group stands now", () => {
  const drawings = ["0 0", "300 100", "950 0"].map((place) => {
    return `<svg><g transform="translate(${place})">${LABEL}</g></svg>`;
  });
  const lefts = drawings.map((markup) => {
    return SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(markup)[0]
      .left;
  });
  assert.deepEqual(lefts, [10, 310, 960]);
  SvgPaintAssertions.assertTextCanvasBounds({ markup: drawings[0] });
  assert.throws(() => {
    SvgPaintAssertions.assertTextCanvasBounds({ markup: drawings[2] });
  }, /outside canvas/);
});

test("a label that did not change follows its group's opacity and type", () => {
  const [plain, large, hidden] = ["", 'letter-spacing="9"', 'opacity="0"'].map(
    (attribute) => {
      return SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
        `<svg><g ${attribute}>${LABEL}</g></svg>`,
      );
    },
  );
  assert.ok(large[0].right > plain[0].right);
  assert.deepEqual(hidden, []);
});

test("equal labels of one drawing stay apart, and their spans follow each other", () => {
  const span = '<tspan dx="0">One</tspan>';
  const [single, first, second] = [span, `${span}${span}`].flatMap((spans) => {
    const label = `<text x="10" y="40" font-size="20">${spans}</text>`;
    return SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
      `<svg>${label}${spans === span ? "" : label}</svg>`,
    );
  });
  const width = single.right - single.left;
  assert.deepEqual([first.left, first.right], [10, 10 + 2 * width]);
  assert.deepEqual([second.left, second.right], [first.left, first.right]);
  assert.notEqual(second.textElementId, first.textElementId);
});

test("a span inside another tag of its text starts where the text stands", () => {
  const [line] = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    '<svg><text x="10" y="40" font-size="20"><g><tspan>One</tspan></g></text></svg>',
  );
  assert.equal(line.left, 10);
});

test("a transform that only matters around text is refused once there is some, every time", () => {
  const read = (content: string): void => {
    SvgPaintAssertions.assertTextCanvasBounds({
      markup: `<svg><g transform="rotate(20)">${content}</g></svg>`,
    });
  };
  read("");
  [1, 2].forEach(() => {
    assert.throws(() => {
      read(LABEL);
    }, /Unsupported relevant SVG transform/);
  });
});

test("a shape that did not change is cut by the clip and group it has now", () => {
  const [half, whole, moved] = [
    { width: 50, place: 0 },
    { width: 100, place: 0 },
    { width: 100, place: 40 },
  ].map(({ width, place }) => {
    return getPaintedInkFromMarkup(
      `<svg><clipPath id="room"><rect x="0" y="0" width="${width}" height="100"/></clipPath><g clip-path="url(#room)"><g transform="translate(${place} 0)"><rect x="10" y="10" width="80" height="20"/></g></g></svg>`,
    ).map(({ left, right }) => {
      return [left, right];
    });
  });
  assert.deepEqual([half, whole, moved], [[[10, 50]], [[10, 90]], [[50, 100]]]);
});
