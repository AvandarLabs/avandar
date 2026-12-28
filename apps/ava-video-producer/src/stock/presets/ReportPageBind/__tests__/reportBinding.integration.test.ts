/** The report gathers, binds and lands in its tray, on the authored frames. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getInkBox, hasOverlap, type PaintedShape } from "./ReportPaint";
import { getFrames, getReportFrame, INPUTS } from "./reportStage";
import type { Input } from "../ReportPageBind.schema";

const STACK_STEP = 12;
const MIN_TRAVEL = 24;

/** Asserts a drawing part exists and returns it. */
function _getPainted({
  shape,
  name,
}: Readonly<{
  shape: PaintedShape | undefined;
  name: string;
}>): PaintedShape {
  assert.ok(shape, `${name} must be painted`);
  return shape;
}

/** The report's parts at one frame, in canvas units. */
function _getReport({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): PaintedShape[] {
  const { header, papers } = getReportFrame({ input, frame });
  assert.equal(papers.length, input.sections.length, `papers at f${frame}`);
  return [
    _getPainted({ shape: header, name: `header at f${frame}` }),
    ...papers,
  ];
}

/** Where each part sits against the first one. */
function _getOffsets(parts: readonly PaintedShape[]): number[][] {
  return parts.map(({ left, top, right, bottom }) => {
    return [
      left - parts[0].left,
      top - parts[0].top,
      right - parts[0].left,
      bottom - parts[0].top,
    ].map((value) => {
      return Number(value.toFixed(6));
    });
  });
}

function _forEachInput(check: (input: Input, name: string) => void): void {
  Object.entries(INPUTS).forEach(([name, input]) => {
    check(input, name);
  });
}

test("the report header paints from f12, before the first excerpt at f22", () => {
  _forEachInput((input, name) => {
    const count = (frame: number) => {
      const { header, papers } = getReportFrame({ input, frame });
      return [header ? 1 : 0, papers.length];
    };
    assert.deepEqual(count(11), [0, 0], `${name} f11`);
    assert.deepEqual(count(12), [1, 0], `${name} f12`);
    assert.deepEqual(count(21), [1, 0], `${name} f21`);
    const [header, numPapers] = count(22);
    assert.equal(header, 1, `${name} f22`);
    assert.ok(numPapers >= 1, `${name} f22`);
  });
});

test("the excerpts lie loose until f42 and are moving by f43", () => {
  _forEachInput((input, name) => {
    const loose = _getReport({ input, frame: 42 });
    loose.slice(1).forEach((paper, index) => {
      assert.ok(
        paper.top - loose[index].bottom >= 6,
        `${name}: excerpt ${index + 1} already touches what is above it`,
      );
      if (index > 0) {
        assert.ok(
          Math.abs(paper.left - loose[index].left) >= STACK_STEP,
          `${name}: excerpt ${index + 1} already lines up with the last one`,
        );
      }
    });
    const [, firstLoose] = loose;
    const [, firstMoving] = _getReport({ input, frame: 43 });
    assert.ok(firstMoving.top < firstLoose.top, `${name} f43`);
  });
});

test("the open frame waits for the excerpts and is gone once they are bound", () => {
  _forEachInput((input, name) => {
    getFrames({ from: 12, to: 167 }).forEach((frame) => {
      const isOpen = getReportFrame({ input, frame }).shapes.some(
        ({ markers }) => {
          return "data-report-scaffold" in markers;
        },
      );
      assert.equal(isOpen, frame < 73, `${name} f${frame}`);
    });
  });
});

test("a stack steps 12 units right per page from f73 through f167", () => {
  _forEachInput((input, name) => {
    if (input.finalView !== "stack") {
      return;
    }
    getFrames({ from: 73, to: 167 }).forEach((frame) => {
      const [, ...papers] = _getReport({ input, frame });
      papers.slice(1).forEach((paper, index) => {
        const step = paper.left - papers[index].left;
        assert.ok(
          Math.abs(step - STACK_STEP) <= 1,
          `${name} f${frame}: page ${index + 2} steps ${step}`,
        );
      });
    });
  });
});

test("a spread keeps one left edge and no covered page from f73 through f167", () => {
  _forEachInput((input, name) => {
    if (input.finalView !== "spread") {
      return;
    }
    getFrames({ from: 73, to: 167 }).forEach((frame) => {
      const [, ...papers] = _getReport({ input, frame });
      papers.slice(1).forEach((paper, index) => {
        assert.ok(
          Math.abs(paper.left - papers[0].left) <= 1,
          `${name} f${frame}: page ${index + 2} starts at ${paper.left}`,
        );
        assert.ok(
          paper.top >= papers[index].bottom,
          `${name} f${frame}: page ${index + 2} covers the one above it`,
        );
      });
    });
  });
});

test("the assembled report keeps every offset from f73 to the loop fade", () => {
  _forEachInput((input, name) => {
    const assembled = _getOffsets(_getReport({ input, frame: 73 }));
    assert.notDeepEqual(
      _getOffsets(_getReport({ input, frame: 72 })),
      assembled,
      `${name}: nothing binds on f73`,
    );
    getFrames({ from: 73, to: 167 }).forEach((frame) => {
      assert.deepEqual(
        _getOffsets(_getReport({ input, frame })),
        assembled,
        `${name} f${frame}`,
      );
    });
  });
});

test("the report only moves down from f91, lands on f132 and drops 24 units or more", () => {
  _forEachInput((input, name) => {
    const getTop = (frame: number) => {
      return _getReport({ input, frame })[0].top;
    };
    const start = getTop(81);
    getFrames({ from: 81, to: 90 }).forEach((frame) => {
      assert.equal(getTop(frame), start, `${name} f${frame} moved early`);
    });
    const tops = getFrames({ from: 90, to: 132, step: 0.25 }).map(getTop);
    tops.slice(1).forEach((top, index) => {
      assert.ok(top >= tops[index], `${name}: rose ${0.25 * index} f in`);
    });
    const end = getTop(132);
    assert.ok(getTop(91) > start, `${name}: still at f91`);
    assert.ok(getTop(131) < end, `${name}: landed before f132`);
    assert.ok(end - start >= MIN_TRAVEL, `${name}: fell ${end - start}`);
    getFrames({ from: 132, to: 167 }).forEach((frame) => {
      assert.equal(getTop(frame), end, `${name} f${frame} left the tray`);
    });
  });
});

test("the tray arrives empty from f81 and stays empty through f90", () => {
  _forEachInput((input, name) => {
    assert.equal(getReportFrame({ input, frame: 80 }).front, undefined, name);
    getFrames({ from: 81, to: 90 }).forEach((frame) => {
      const { front, papers, shapes } = getReportFrame({ input, frame });
      _getPainted({ shape: front, name: `${name}: tray at f${frame}` });
      const tray = shapes.filter(({ markers }) => {
        return "data-destination" in markers || "data-tray-mouth" in markers;
      });
      papers.forEach((paper) => {
        tray.forEach((part) => {
          assert.equal(
            hasOverlap(getInkBox(paper), getInkBox(part)),
            false,
            `${name} f${frame}: a page is already in the tray`,
          );
        });
      });
    });
  });
});

test("a gap stays open below the last page until f132", () => {
  _forEachInput((input, name) => {
    getFrames({ from: 81, to: 131.75, step: 0.25 }).forEach((frame) => {
      const { front, lip, papers } = getReportFrame({ input, frame });
      const open = _getPainted({
        shape: front,
        name: `${name}: tray at f${frame}`,
      });
      const lowest = Math.max(...papers.map(prop("bottom")));
      assert.equal(lip, undefined, `${name} f${frame}: closed early`);
      assert.ok(
        open.top - lowest >= 6,
        `${name} f${frame}: page ends at ${lowest}, tray at ${open.top}`,
      );
    });
  });
});

test("the lip covers the foot of the last page from f132", () => {
  _forEachInput((input, name) => {
    getFrames({ from: 132, to: 167 }).forEach((frame) => {
      const { lip, papers, shapes } = getReportFrame({ input, frame });
      const front = _getPainted({
        shape: lip,
        name: `${name}: lip at f${frame}`,
      });
      const last = papers[papers.length - 1];
      assert.ok(
        last.bottom > front.top && last.bottom < front.bottom,
        `${name} f${frame}: page ends at ${last.bottom}, lip at ${front.top}`,
      );
      assert.ok(front.order > last.order, `${name}: the lip is in front`);
      papers.forEach((paper) => {
        assert.ok(
          paper.left >= front.left && paper.right <= front.right,
          `${name} f${frame}: a page is wider than the tray`,
        );
      });
      const mouth = shapes.find(({ markers }) => {
        return "data-tray-mouth" in markers;
      });
      const opening = _getPainted({
        shape: mouth,
        name: `${name}: mouth at f${frame}`,
      });
      assert.ok(opening.order < last.order, `${name}: the mouth is behind`);
      assert.ok(
        opening.top < front.top &&
          last.top < opening.top &&
          last.left > opening.left &&
          last.right < opening.right,
        `${name} f${frame}: the page does not fill the opening`,
      );
    });
  });
});

test("the contact edge lights on f132, never before, and rests by f150", () => {
  _forEachInput((input, name) => {
    const getContact = (frame: number) => {
      return getReportFrame({ input, frame }).shapes.find(({ markers }) => {
        return "data-contact-edge" in markers;
      });
    };
    getFrames({ from: 81, to: 131, step: 0.5 }).forEach((frame) => {
      assert.equal(getContact(frame), undefined, `${name} f${frame}`);
    });
    const contact = _getPainted({
      shape: getContact(132),
      name: `${name}: contact edge`,
    });
    const { lip, papers } = getReportFrame({ input, frame: 132 });
    const last = papers[papers.length - 1];
    assert.equal(contact.top, lip?.top, name);
    assert.deepEqual(
      [contact.left, contact.right],
      [last.left, last.right],
      name,
    );
    assert.equal(getContact(150), undefined, `${name}: still lit at f150`);
  });
});

test("pages keep their size and the source order through the whole drop", () => {
  _forEachInput((input, name) => {
    const getSizes = (frame: number) => {
      return _getReport({ input, frame }).map((part) => {
        return [part.right - part.left, part.bottom - part.top].map((size) => {
          return size.toFixed(6);
        });
      });
    };
    getFrames({ from: 73, to: 167 }).forEach((frame) => {
      assert.deepEqual(getSizes(frame), getSizes(73), `${name} f${frame}`);
    });
    const { papers } = getReportFrame({ input, frame: 150 });
    assert.deepEqual(
      papers.map(({ markers }) => {
        return markers["data-page-paper"];
      }),
      input.sections.map(prop("id")),
      name,
    );
  });
});

test("turning page numbers off moves nothing else", () => {
  _forEachInput((input, name) => {
    [42, 60, 90, 110, 150].forEach((frame) => {
      const getParts = (showPageNumbers: boolean) => {
        const drawn = getReportFrame({
          input: { ...input, showPageNumbers },
          frame,
        });
        const texts = drawn.texts.filter(({ markers }) => {
          return !("data-page-number" in markers);
        });
        return [...[drawn.header, ...drawn.papers, drawn.front], ...texts].map(
          (part) => {
            return part && [part.left, part.top, part.right, part.bottom];
          },
        );
      };
      assert.deepEqual(getParts(true), getParts(false), `${name} f${frame}`);
    });
  });
});
