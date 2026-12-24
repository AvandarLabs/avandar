import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  COHORT_INPUTS,
  cohortStage,
  getCellMarksFromMarkup,
  getColumnCenter,
  getLettersFromMarkup,
  getPaintThemesForInput,
} from "./cohortStage";
import type { Input } from "../DoseCohortReturnPaths.schema";

const { draw } = cohortStage;
const FRAMES = [20, 29, 38, 47, 60, 72, 90, 104, 150];
const LEAST_CLEARANCE = 4;

function _forEachPicture(
  check: (
    options: Readonly<{ input: Input; themeName: string; name: string }>,
  ) => void,
): void {
  Object.entries(COHORT_INPUTS).forEach(([name, input]) => {
    getPaintThemesForInput(input).forEach((themeName) => {
      check({ input, themeName, name: `${name} ${themeName}` });
    });
  });
}

/**
 * The lines of a frame. A box of a curve reaches to the point that pulls it,
 * and the top of an arch or a gate only gets halfway there.
 */
function _getInks(markup: string): Ink[] {
  return getPaintedInkFromMarkup(markup).map((ink) => {
    const isArch =
      ink.data["data-visit-arch"] !== undefined ||
      ink.data["data-baseline-gate"] !== undefined;
    const isTop = isArch && ink.right - ink.left > 20;
    return isTop ? { ...ink, top: (ink.top + ink.bottom) / 2 } : ink;
  });
}

/** The painted box of every person, by row. */
function _getFigures({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): Box[] {
  const inks = _getInks(markup);
  return input.participants.map(({ id }) => {
    const box = getUnion(
      inks.filter(({ data }) => {
        return data["data-cohort-person"] === id;
      }),
    );
    assert.ok(box, id);
    return box;
  });
}

test("headers and fractions stand over their column on every frame", () => {
  _forEachPicture(({ input, themeName, name }) => {
    // Centered text keeps the space after its last letter.
    const { letterSpacing = 0 } =
      cohortStage.getTheme(themeName).semantic.text.graphic.data;
    const trailing = (Math.max(0, letterSpacing) * 12) / 2;
    FRAMES.forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const letters = getLettersFromMarkup(markup);
      input.visits.forEach(({ label }, visitIndex) => {
        const center = getColumnCenter(visitIndex);
        const header = letters.find((box) => {
          return box.label === label && Math.abs(box.left - center) < 76;
        });
        assert.ok(header, `${name} f${frame} ${label}`);
        const middle = (header.left + header.right) / 2;
        assert.ok(
          Math.abs(middle - center) <= 2 + trailing,
          `${name} f${frame} ${middle}`,
        );
      });
      letters
        .filter(({ label }) => {
          return /^\d\/\d$/.test(label);
        })
        .forEach(({ left, right }, visitIndex) => {
          const off = (left + right) / 2 - getColumnCenter(visitIndex);
          assert.ok(Math.abs(off) <= 2, `${name} f${frame} ${off}`);
        });
    });
  });
});

test("every mark and figure keeps clear of the other ones and of the next row", () => {
  _forEachPicture(({ input, themeName, name }) => {
    [29, 104, 150].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const figures = _getFigures({ markup, input });
      const marks = getCellMarksFromMarkup(markup);
      const rows = input.participants.map(({ id }, row) => {
        const own = marks.filter(({ personId }) => {
          return personId === id;
        });
        return [figures[row], ...own];
      });
      rows.forEach((boxes, row) => {
        boxes.forEach((box) => {
          rows
            .slice(row + 1)
            .flat()
            .forEach((other) => {
              assert.ok(
                getDistance(box, other) >= LEAST_CLEARANCE,
                `${name} f${frame} row ${row}: ${getDistance(box, other)}`,
              );
            });
        });
        // Everyone has arrived by the hold, beside the mark of their visit.
        const [figure, ...own] = frame === 150 ? boxes : [];
        own.forEach((mark) => {
          assert.ok(getDistance(figure, mark) >= LEAST_CLEARANCE, name);
        });
      });
    });
  });
});

test("arches stay in their own row, clear of every other row's marks", () => {
  _forEachPicture(({ input, themeName, name }) => {
    const markup = draw({ frame: 150, input, themeName });
    const marks = getCellMarksFromMarkup(markup);
    const arches = _getInks(markup).filter(({ data }) => {
      return data["data-visit-arch"] !== undefined;
    });
    assert.ok(arches.length > 0, name);
    arches.forEach((arch) => {
      marks.forEach((mark) => {
        assert.ok(!isOverlapping(arch, mark), name);
        assert.ok(
          arch.data["data-visit-arch"] === mark.personId ||
            getDistance(arch, mark) >= LEAST_CLEARANCE,
          name,
        );
      });
    });
  });
});

test("no words run into each other, a mark or the edge in any theme", () => {
  _forEachPicture(({ input, themeName, name }) => {
    [29, 104, 150].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const letters = getLettersFromMarkup(markup);
      const inks = _getInks(markup);
      letters.forEach((box, index) => {
        const where = `${name} f${frame} ${JSON.stringify(box)}`;
        assert.ok(box.left >= 0 && box.right <= 960, where);
        assert.ok(box.top >= 0 && box.bottom <= 600, where);
        letters.slice(index + 1).forEach((other) => {
          assert.ok(
            !isOverlapping(box, other),
            `${where} ${JSON.stringify(other)}`,
          );
        });
        inks.forEach((ink) => {
          assert.ok(
            !isOverlapping(box, ink),
            `${where} ${JSON.stringify(ink)}`,
          );
        });
      });
    });
  });
});
