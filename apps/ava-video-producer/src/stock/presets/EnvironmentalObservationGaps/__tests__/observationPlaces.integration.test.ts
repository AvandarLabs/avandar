import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawObservation,
  getMarkedInk,
  OBSERVATION_INPUTS,
  observationStage,
} from "./observationStage";

const { getTheme, paintThemes } = observationStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

const HAND_DRAWN = /<path d="(M[^"a-zHVZ]*)"([^>]*)><\/path>/g;

/** A frame in which every stroke of a hand-drawn line is its own path. */
function _getMarkupWithSingleStrokes(markup: string): string {
  return markup
    .replaceAll(/<defs>.*?<\/defs>/g, "")
    .replaceAll(HAND_DRAWN, (_path, d: string, paint: string) => {
      return d
        .split(/(?=M)/)
        .map((stroke) => {
          return `<path d="${stroke.trim()}"${paint}></path>`;
        })
        .join("");
    });
}

/** Marks that no words may stand on. The number of a ring is in its ring. */
function _isObstacle({ data }: Ink): boolean {
  return ["data-key", "data-team-position", "data-globe-context"].some(
    (name) => {
      return data[name] !== undefined;
    },
  );
}

/** The box of every cell by its ID. */
function _getCells(markup: string): Map<string, Box> {
  return new Map(
    getMarkedInk({ markup, name: "data-cell-area" }).map((ink) => {
      return [ink.data["data-observation-cell"], ink];
    }),
  );
}

/** Everything painted of each ring, by the ID of its check. */
function _getRings(markup: string): Map<string, Box> {
  const inks = getMarkedInk({ markup, name: "data-ring" });
  const ids = new Set(
    inks.map(({ data }) => {
      return data["data-ring"];
    }),
  );
  return new Map(
    [...ids].map((id) => {
      const parts = inks.filter(({ data }) => {
        return data["data-ring"] === id;
      });
      return [id, getUnion(parts)!];
    }),
  );
}

(["default", "minimum", "changed", "offset", "wide", "measured"] as const)
  .flatMap((name) => {
    return [{ name }];
  })
  .forEach(({ name }) => {
    test(`no words run into words, marks or lines: ${name}`, () => {
      const input = OBSERVATION_INPUTS[name];
      paintThemes.forEach((themeName) => {
        [20, 60, 119].forEach((frame) => {
          const drawn = drawObservation({ frame, input, themeName });
          const where = `${themeName} f${frame}`;
          // The number of a ring stands in it on purpose.
          const markup = getMarkupWithoutHandDrawnLines(drawn).replaceAll(
            /<g data-ring=.*?<\/g>/g,
            "",
          );
          assert.deepEqual(
            listWordClashes({ markup, isMark: _isObstacle }),
            [],
            where,
          );
          const lines = _getMarkupWithSingleStrokes(drawn);
          assert.deepEqual(listStruckWords(lines), [], where);
        });
      });
    });
  });

test("everything painted is on the stage", () => {
  (["default", "wide"] as const).forEach((name) => {
    const input = OBSERVATION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [14, 30, 75, 119].forEach((frame) => {
        const markup = drawObservation({ frame, input, themeName });
        const visible = markup.replaceAll(/<defs>.*?<\/defs>/g, "");
        getPaintedInkFromMarkup(visible).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("the cloud and its waves stay on the map and under its name", () => {
  paintThemes.forEach((themeName) => {
    [20, 35, 40, 48].forEach((frame) => {
      const markup = drawObservation({ frame, themeName });
      const map = getUnion([..._getCells(markup).values()])!;
      const cloud = getMarkedInk({ markup, name: "data-cloud-layer" });
      cloud.forEach((ink) => {
        assert.ok(isInside(ink, map), `${themeName} f${frame}`);
      });
    });
  });
});

test("a ring with its number stays in its cell, clear of the words", () => {
  (
    ["default", "changed", "offset", "wide", "measured", "reversed"] as const
  ).forEach((name) => {
    const input = OBSERVATION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const markup = drawObservation({ frame: 119, input, themeName });
      const where = `${themeName} ${name}`;
      const cells = _getCells(markup);
      const rings = _getRings(markup);
      const words = getWordsFromMarkup(markup);
      assert.equal(rings.size, input.fieldChecks.length, where);
      input.fieldChecks.forEach(({ id, cellId }, index) => {
        const [ring, cell] = [rings.get(id)!, cells.get(cellId)!];
        const inner = {
          left: cell.left + 2,
          top: cell.top + 2,
          right: cell.right - 2,
          bottom: cell.bottom - 2,
        };
        assert.ok(isInside(ring, inner), where);
        const inside = words.filter((word) => {
          return isOverlapping(word, ring);
        });
        assert.deepEqual(
          inside.map(({ label }) => {
            return label;
          }),
          [String(index + 1)],
          where,
        );
        assert.ok(isInside(inside[0], ring), where);
      });
      const boxes = [...rings.values()];
      boxes.forEach((box, index) => {
        boxes.slice(index + 1).forEach((other) => {
          assert.ok(getDistance(box, other) > 4, where);
        });
      });
    });
  });
});

test("the sampler never strikes a ring that is already placed", () => {
  (["changed", "measured", "separated", "reversed"] as const).forEach(
    (name) => {
      const input = OBSERVATION_INPUTS[name];
      ["classic", "heavy-lines", "wildest-lines"].forEach((themeName) => {
        getQuarterFrames({ from: 82, to: 120 }).forEach((frame, step) => {
          if (themeName !== "classic" && step % 5 !== 0) {
            return;
          }
          const markup = drawObservation({ frame, input, themeName });
          const visit = frame < 100 ? 0 : frame < 118 ? 1 : 2;
          const contact = [82, 100, 118][visit];
          const rings = [..._getRings(markup).values()];
          // The last ring is touched while the tool still stands at it.
          const isTouching = frame < contact + 7 || visit === 2;
          const others = isTouching ? rings.slice(0, -1) : rings;
          const team = getMarkedInk({ markup, name: "data-team-position" });
          const isStruck = team.some((part) => {
            return others.some((ring) => {
              return isOverlapping(part, ring);
            });
          });
          assert.ok(!isStruck, `${themeName} ${name} f${frame}`);
        });
      });
    },
  );
});

test("the sampler shows two arms, reaching or not", () => {
  (["default", "changed", "wide"] as const).forEach((name) => {
    const input = OBSERVATION_INPUTS[name];
    getQuarterFrames({ from: 71, to: 120 }).forEach((frame) => {
      const people = getPeopleFromMarkup(drawObservation({ frame, input }));
      assert.equal(people.length, 1);
      const { clear, apart } = getArmCounts(people[0]);
      assert.deepEqual([clear, apart], [2, 2], `${name} f${frame}`);
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "measured"] as const).forEach((name) => {
      [20, 60, 82, 119].forEach((frame) => {
        const drawn = drawObservation({
          frame,
          themeName,
          input: OBSERVATION_INPUTS[name],
        });
        // The hatch leaves the ground between its lines.
        const markup = drawn.replaceAll(/fill="url\([^"]*"/g, 'fill="none"');
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("an area stands next to its own name and far from the next key", () => {
  const input = OBSERVATION_INPUTS.default;
  const { copy } = input;
  paintThemes.forEach((themeName) => {
    const markup = drawObservation({ frame: 60, input, themeName });
    const words = getWordsFromMarkup(markup);
    const keys = getMarkedInk({ markup, name: "data-key" });
    const nextKeyLeft = Math.max(
      ...keys.map(({ left }) => {
        return left;
      }),
    );
    const [amount] = words.filter(({ label }) => {
      return label === "4";
    });
    const unit = words
      .filter(({ label }) => {
        return label === copy.areaUnit;
      })
      .sort((first, second) => {
        return first.left - second.left;
      })[0];
    // The name may take more than one line.
    const nameRight = Math.max(
      ...words
        .filter(({ label, left, top }) => {
          return (
            left < amount.left && top > 410 && copy.observed.includes(label)
          );
        })
        .map(({ right }) => {
          return right;
        }),
    );
    const gap = amount.left - nameRight;
    assert.ok(gap > 0 && gap < 30, `${themeName} ${gap}`);
    assert.ok(unit.left - amount.right < 24, themeName);
    assert.ok(nextKeyLeft - unit.right > 2 * gap, `${themeName} next key`);
  });
});

test("the cloud hides what is under it until it lifts", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawObservation({ frame: 35, themeName });
    const [layer] = markup.match(/<g data-cloud-layer.*?<\/g>/)!;
    const sheets = [...layer.matchAll(/<rect[^>]*fill-opacity="([^"]*)"/g)];
    const gaps = sheets.map(([, opacity]) => {
      return 1 - Number(opacity);
    });
    const seen = gaps.reduce((share, gap) => {
      return share * gap;
    }, 1);
    assert.ok(seen < 0.1, `${themeName} ${seen}`);
    // It gets thinner to its edge, where only the first sheet is.
    assert.ok(gaps[0] > 0.4 && gaps.length > 2, themeName);
  });
});
