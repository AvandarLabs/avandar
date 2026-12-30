import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  DRIFT_INPUTS,
  DRIFT_NAMES,
  driftStage,
  getPaintThemes,
  getPlace,
  getTexts,
  TINY_NAMES,
  TOO_WIDE_THEMES,
} from "./driftStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../DocumentRegionDriftCheck.schema";

const { drawShot, getMarkedBox, getMarkedInk, getTheme } = driftStage;
/** The marks that stand for blanks belong to the words over them. */
const BLANK_MARKS = /<rect data-literal-underline=""[^>]*><\/rect>/gu;
const SIDES = ["saved", "current"] as const;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
const TIMING_THEMES = driftStage.timingThemes;

/** Where the page number is: the words "Page: 2". */
function _getPageNumber(
  shot: Readonly<Shot<Input> & Readonly<{ input: Input }>>,
): Box {
  return getTexts(shot).find(({ label }) => {
    return label === `Page: ${shot.input.saved.page}`;
  })!;
}

/** A box that is larger by so much on every side. */
function _getGrown({ box, by }: Readonly<{ box: Box; by: number }>): Box {
  const { left, top, right, bottom } = box;
  return {
    left: left - by,
    top: top - by,
    right: right + by,
    bottom: bottom + by,
  };
}

DRIFT_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = DRIFT_INPUTS[name];
    getPaintThemes(name).forEach((themeName) => {
      [28, 50, 62, 89, 102].forEach((frame) => {
        const shot = { frame, input, themeName };
        const markup = drawShot(shot).replace(BLANK_MARKS, "");
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
        getTexts(shot).forEach((text) => {
          assert.ok(isInside(text, STAGE), `${where} ${text.label}`);
        });
      });
    });
  });
});

test("no edge of the region runs through the page number", () => {
  const shares = [0, 3, 8, 14, 20, 50, 80, 86, 91, 97, 100];
  shares.forEach((left, index) => {
    shares.slice(index + 1).forEach((right) => {
      shares.forEach((top, topIndex) => {
        shares.slice(topIndex + 1).forEach((bottom) => {
          const { saved } = DRIFT_INPUTS.default;
          const input: Input = {
            ...DRIFT_INPUTS.default,
            saved: { ...saved, box: [left, top, right, bottom] },
          };
          const shot = { frame: 50, input };
          const words = _getPageNumber(shot);
          const box = getPlace({
            ...{ ...shot, side: "saved" },
            part: "data-saved-region",
          });
          const page = getPlace({
            ...{ ...shot, side: "saved" },
            part: "data-page-outline",
          });
          const where = JSON.stringify(input.saved.box);
          assert.ok(isInside(words, page), `${where} on its page`);
          const isFree =
            !isOverlapping(words, _getGrown({ box, by: 1 })) ||
            isInside(words, _getGrown({ box, by: -1 }));
          assert.ok(isFree, where);
        });
      });
    });
  });
});

test("only a tiny region has a line, from its edge to a name of its own", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    TIMING_THEMES.forEach((themeName) => {
      SIDES.forEach((side) => {
        const shot = { frame: 50, input, themeName };
        const where = `${name} ${themeName} ${side}`;
        const line = getMarkedBox({
          ...shot,
          name: "data-region-leader",
          value: side,
        });
        if (!TINY_NAMES.includes(name)) {
          assert.equal(line, undefined, where);
          return;
        }
        const box = getPlace({ ...shot, side, part: "data-saved-region" });
        const page = getPlace({ ...shot, side, part: "data-page-outline" });
        assert.ok(line, where);
        assert.ok(Math.abs(line.top - box.bottom) <= 1.5, `${where} start`);
        const center = (box.left + box.right) / 2;
        assert.ok(line.left <= center && line.right >= center, where);
        assert.ok(line.left >= page.left && line.right <= page.right, where);
        const key = getMarkedBox({
          ...shot,
          name: "data-region-key",
          value: side,
        })!;
        assert.ok(Math.abs(line.bottom - key.top) <= 3, `${where} end`);
        const names = getTexts(shot).filter(({ label, left }) => {
          return label === input.labels.geometry && left > key.right;
        });
        const [own] = names.sort((one, other) => {
          return one.left - other.left;
        });
        assert.ok(own.left - key.right < 16 && own.opacity >= 0.9, where);
        assert.ok(own.top < key.bottom && own.bottom > key.top, where);
      });
    });
  });
});

test("the page that comes in passes no word, line or page", () => {
  const input = DRIFT_INPUTS.tinyBox;
  [...TIMING_THEMES, "wildest-lines"].forEach((themeName) => {
    getQuarterFrames({ from: 12, to: 52 }).forEach((frame) => {
      const shot = { frame, input, themeName };
      const page = getMarkedBox({
        ...shot,
        name: "data-page-outline",
        value: "current",
      })!;
      const where = `${themeName} f${frame}`;
      assert.ok(page.right <= 960 && page.bottom <= 600, where);
      getTexts(shot).forEach((text) => {
        assert.ok(!isOverlapping(text, page), `${where} ${text.label}`);
      });
      [
        { name: "data-page-outline", value: "saved" },
        { name: "data-row-cell" },
        { name: "data-region-key" },
      ].forEach((mark) => {
        getMarkedInk({ ...shot, ...mark }).forEach((ink) => {
          assert.ok(!isOverlapping(ink, page), `${where} ${mark.name}`);
        });
      });
    });
  });
});

test("the verdict stands between the pages and touches neither", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    getPaintThemes(name).forEach((themeName) => {
      const shot = { frame: 102, input, themeName };
      const where = `${name} ${themeName}`;
      const verdict = getMarkedBox({ ...shot, name: "data-verdict" })!;
      [
        "data-page-outline",
        "data-saved-region",
        "data-row-cell",
        "data-row-result",
        "data-region-leader",
      ].forEach((mark) => {
        getMarkedInk({ ...shot, name: mark }).forEach((ink) => {
          assert.ok(!isOverlapping(verdict, ink), `${where} ${mark}`);
        });
      });
      const [saved, current] = SIDES.map((side) => {
        return getPlace({ ...shot, side, part: "data-page-outline" });
      });
      assert.ok(verdict.left > saved.right, where);
      assert.ok(verdict.right < current.left, where);
      const said = getTexts(shot).filter((text) => {
        return isOverlapping(text, verdict);
      });
      assert.equal(said.length, 1, where);
      assert.ok(isInside(said[0], verdict), where);
    });
  });
});

test("every value is inside its own cell, under the page of its side", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    getPaintThemes(name).forEach((themeName) => {
      const shot = { frame: 102, input, themeName };
      const texts = getTexts(shot);
      SIDES.forEach((side) => {
        const page = getPlace({ ...shot, side, part: "data-page-outline" });
        (["header", "fingerprint"] as const).forEach((row) => {
          const where = `${name} ${themeName} ${side} ${row}`;
          const cell = getMarkedBox({
            ...shot,
            name: "data-row-cell",
            value: `${side}.${row}`,
          })!;
          assert.ok(Math.abs(cell.left - page.left) <= 4, where);
          assert.ok(cell.top > page.bottom, where);
          const inCell = texts.filter((text) => {
            return isInside(text, cell);
          });
          const caption = row === "header" ? "Header" : "Fingerprint";
          assert.equal(inCell[0].label, caption, where);
          const hasValue = input[side][row].trim() !== "";
          assert.ok(!hasValue || inCell.length === 2, where);
        });
      });
    });
  });
});

test("exact text without room is refused by name and never cut", () => {
  TOO_WIDE_THEMES.forEach((themeName) => {
    assert.throws(() => {
      drawShot({ frame: 102, input: DRIFT_INPUTS.dense, themeName });
    }, /saved\.header: word-overflow/u);
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "dense", "tinyBox"] as const).forEach((name) => {
      [28, 62, 89, 102].forEach((frame) => {
        const input = DRIFT_INPUTS[name];
        const markup = drawShot({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the detector's number is never colored and never the brightest", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground, accent, highlight } = getTheme(themeName).semantic.color;
    const shot = { frame: 102, themeName };
    const words = [...drawShot(shot).matchAll(/<text[^>]*>/gu)].map(([tag]) => {
      const fill = tag.match(/ fill="([^"]*)"/u)?.[1] ?? "";
      return { tag, fill };
    });
    const getFill = (label: string): string => {
      return words.find(({ tag }) => {
        return tag.includes(`aria-label="${label}"`);
      })!.fill;
    };
    const detector = getFill("Detector table number: 4");
    assert.ok(![accent, highlight].includes(detector), themeName);
    const [quiet, loud] = [detector, getFill("Saved selection")].map((fill) => {
      return getPaintedContrast({ fill, opacity: 1, ground });
    });
    assert.ok(quiet <= loud + 1e-6, themeName);
  });
});
