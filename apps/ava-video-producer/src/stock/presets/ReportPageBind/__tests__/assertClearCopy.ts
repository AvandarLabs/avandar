import assert from "node:assert/strict";
import {
  getInkBox,
  hasLineInBox,
  hasOverlap,
  isInside,
  type PaintedShape,
  type PaintedText,
  type ReportFrame,
} from "./ReportPaint";

/** The paper a text belongs to, by the groups it is painted in. */
function _getOwnPaper({
  text,
  report,
}: Readonly<{ text: PaintedText; report: ReportFrame }>):
  | PaintedShape
  | undefined {
  if ("data-destination" in text.markers) {
    return report.front;
  }
  if ("data-report-header" in text.markers) {
    return report.header;
  }
  return report.papers.find(({ markers }) => {
    return markers["data-page-paper"] === text.markers["data-page"];
  });
}

/**
 * Asserts that every text of one frame lies inside its own paper, clear of
 * every other text, of every line painted on that paper and of whatever is
 * painted over it.
 */
export function assertClearCopy({
  report,
  context,
}: Readonly<{ report: ReportFrame; context: string }>): void {
  const { shapes, texts } = report;
  texts.forEach((text, index) => {
    const paper = _getOwnPaper({ text, report });
    assert.ok(paper, `${context}: "${text.label}" has no paper`);
    assert.ok(
      isInside(text, paper),
      `${context}: "${text.label}" leaves its paper ${JSON.stringify([text.left, text.top, text.right, text.bottom])} ${JSON.stringify([paper.left, paper.top, paper.right, paper.bottom])}`,
    );
    shapes
      .filter(({ order, isFilled }) => {
        return isFilled && order > text.paintIndex;
      })
      .forEach((shape) => {
        assert.equal(
          hasOverlap(text, getInkBox(shape)),
          false,
          `${context}: "${text.label}" is covered by ${JSON.stringify(shape)}`,
        );
      });
    shapes
      .filter(({ order }) => {
        // A line behind the paper is hidden by it.
        return order >= paper.order;
      })
      .forEach((shape) => {
        assert.equal(
          hasLineInBox({ shape, box: text }),
          false,
          `${context}: a line of ${JSON.stringify(shape.markers)} crosses "${text.label}"`,
        );
      });
    texts.slice(index + 1).forEach((other) => {
      assert.equal(
        hasOverlap(text, other),
        false,
        `${context}: "${text.label}" runs into "${other.label}"`,
      );
    });
  });
}
