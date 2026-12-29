import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../DocumentRegionDriftCheck.metadata";
import {
  DRIFT_INPUTS,
  DRIFT_NAMES,
  driftStage,
  getOpacity,
  getPlace,
  getTexts,
  MATCHED_NAMES,
} from "./driftStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../DocumentRegionDriftCheck.schema";

const { drawShot, getMarkedInk, timingThemes } = driftStage;
const SIDES = ["saved", "current"] as const;
const ROWS = [
  { row: "header", cue: 51, last: 62 },
  { row: "fingerprint", cue: 78, last: 89 },
] as const;

/** The verdict an input gets, and the one it does not get. */
function _getVerdicts(name: string): { given: string; other: string } {
  const { matched, review } = DRIFT_INPUTS.default.labels;
  return MATCHED_NAMES.includes(name)
    ? { given: matched, other: review }
    : { given: review, other: matched };
}

/** The paint of a part: where it is and how it looks. */
function _getLook(shot: Readonly<Shot<Input> & Readonly<{ name: string }>>) {
  return getMarkedInk(shot).map(({ color, opacity, left, top }) => {
    return { color, opacity, left, top };
  });
}

test("the stage is empty before f12, and pages and rows are read by f28", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      const shot = { frame, input };
      assert.deepEqual(getTexts(shot), [], `${name} f${frame}`);
      ["data-page-outline", "data-saved-region", "data-row-cell"].forEach(
        (mark) => {
          assert.deepEqual(getMarkedInk({ ...shot, name: mark }), [], name);
        },
      );
    });
    timingThemes.forEach((themeName) => {
      const shot = { frame: 28, input, themeName };
      const { saved, current, labels, copy } = input;
      const texts = [
        ...[labels.saved, labels.current, labels.geometry],
        ...Object.values(copy),
        ...["Header", "Fingerprint", `Page: ${saved.page}`],
      ];
      texts.forEach((text) => {
        assert.ok(getOpacity({ ...shot, text }) >= 0.9, `${name} ${text}`);
      });
      const values = getMarkedInk({ ...shot, name: "data-row-cell" });
      assert.ok(values.length >= 4, name);
      [saved.fingerprint, current.fingerprint].forEach((text) => {
        assert.match(
          drawShot(shot),
          new RegExp(`data-literal-value="${text}"`, "u"),
        );
      });
    });
  });
});

test("the region has the same place on both pages while one comes in", () => {
  const frames = [14, 41, 50, 150, ...getQuarterFrames({ from: 13, to: 51 })];
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    const [x1, y1, x2, y2] = input.saved.box;
    const wanted = [3 * x1, 2 * y1, 3 * x2, 2 * y2];
    timingThemes.concat("wildest-lines").forEach((themeName) => {
      frames
        .filter((frame) => {
          return name === "default" || Number.isInteger(frame / 10);
        })
        .forEach((frame) => {
          SIDES.forEach((side) => {
            const shot = { frame, input, themeName, side };
            const page = getPlace({ ...shot, part: "data-page-outline" });
            const box = getPlace({ ...shot, part: "data-saved-region" });
            [
              box.left - page.left,
              box.top - page.top,
              box.right - page.left,
              box.bottom - page.top,
            ].forEach((place, index) => {
              const error = Math.abs(place - wanted[index]);
              assert.ok(error <= 0.1, `${name} ${themeName} f${frame} ${side}`);
            });
          });
        });
    });
  });
});

test("the current page comes from the right and stands by f50", () => {
  timingThemes.forEach((themeName) => {
    const at = (frame: number) => {
      const shot = { frame, themeName, side: "current" } as const;
      return getPlace({ ...shot, part: "data-page-outline" });
    };
    const start = at(12);
    assert.ok(Math.abs(start.left - 608) < 1 && Math.abs(start.top - 196) < 1);
    const end = at(50);
    assert.ok(Math.abs(end.left - 508) < 0.01, themeName);
    assert.ok(Math.abs(end.top - 180) < 0.01, themeName);
    getQuarterFrames({ from: 12, to: 50 }).reduce((last, frame) => {
      const place = at(frame);
      assert.ok(place.left <= last.left + 1e-6, `${themeName} f${frame}`);
      assert.ok(place.top <= last.top + 1e-6, `${themeName} f${frame}`);
      return place;
    }, start);
  });
});

test("each row is neutral until its own cue, then lit as one", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    timingThemes.forEach((themeName) => {
      ROWS.forEach(({ row, cue, last }) => {
        const where = `${name} ${themeName} ${row}`;
        const at = (frame: number) => {
          return getMarkedInk({
            ...{ frame, input, themeName },
            name: "data-row-result",
            value: row,
          });
        };
        [28, 50, cue - 0.25].forEach((frame) => {
          assert.deepEqual(at(frame), [], `${where} f${frame}`);
        });
        assert.ok(at(cue).length > 0, where);
        [last, 101, 150].forEach((frame) => {
          at(frame).forEach(({ opacity }) => {
            assert.ok(opacity >= 0.9, `${where} f${frame}`);
          });
        });
        const outlines = SIDES.map((side) => {
          const ink = at(last).filter(({ data }) => {
            return data["data-lit-cell"] === side;
          });
          return new Set(ink.map(prop("color")));
        });
        assert.equal(outlines[0].size, 1, where);
        assert.deepEqual(outlines[0], outlines[1], where);
      });
    });
  });
});

test("equal and different rows have another sign and another color", () => {
  const getSign = ({
    name,
    row,
  }: Readonly<{ name: keyof typeof DRIFT_INPUTS; row: string }>) => {
    const shot = { frame: 101, input: DRIFT_INPUTS[name] };
    const ink = getMarkedInk({ ...shot, name: "data-row-sign", value: row });
    const [cell] = getMarkedInk({
      ...shot,
      name: "data-row-result",
      value: row,
    }).filter(({ data }) => {
      return data["data-lit-cell"] === "saved";
    });
    return { numLines: ink.length, color: cell.color };
  };
  const equal = getSign({ name: "default", row: "header" });
  const different = getSign({ name: "default", row: "fingerprint" });
  assert.equal(equal.numLines + 1, different.numLines);
  assert.notEqual(equal.color, different.color);
  (["headerSpace", "emptyHeader"] as const).forEach((name) => {
    assert.deepEqual(getSign({ name, row: "header" }), different, name);
    assert.deepEqual(getSign({ name, row: "fingerprint" }), equal, name);
  });
  assert.deepEqual(getSign({ name: "changed", row: "fingerprint" }), equal);
  assert.deepEqual(getSign({ name: "minimum", row: "header" }), equal);
});

test("the region keeps its look whatever the rows and the verdict say", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    const before = _getLook({ frame: 50, input, name: "data-saved-region" });
    [62, 89, 102, 150].forEach((frame) => {
      const look = _getLook({ frame, input, name: "data-saved-region" });
      assert.deepEqual(look, before, `${name} f${frame}`);
    });
    const later = getMarkedInk({ frame: 150, input, name: "data-row-result" });
    const verdict = getMarkedInk({ frame: 150, input, name: "data-verdict" });
    const used = new Set(before.map(prop("color")));
    [...later, ...verdict]
      .filter(({ data }) => {
        return (
          data["data-lit-cell"] !== undefined ||
          data["data-verdict-accent"] !== undefined
        );
      })
      .forEach(({ color }) => {
        assert.ok(!used.has(color), `${name} ${color}`);
      });
  });
});

test("one verdict and its accent are there at f102, and nothing before", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    const { given, other } = _getVerdicts(name);
    const isLongest = name === "dense";
    timingThemes.forEach((themeName) => {
      const shot = { input, themeName };
      const where = `${name} ${themeName}`;
      [28, 62, 89, 101, 101.75].forEach((frame) => {
        const at = { ...shot, frame };
        assert.deepEqual(getMarkedInk({ ...at, name: "data-verdict" }), []);
        if (!isLongest) {
          [given, other].forEach((text) => {
            assert.equal(getOpacity({ ...at, text }), 0, `${where} f${frame}`);
          });
        }
      });
      [102, 113, 150].forEach((frame) => {
        const at = { ...shot, frame };
        const accent = getMarkedInk({ ...at, name: "data-verdict-accent" });
        assert.ok(accent.length > 0, where);
        accent.forEach(({ opacity }) => {
          assert.ok(opacity >= 0.9, where);
        });
        if (!isLongest) {
          assert.ok(getOpacity({ ...at, text: given }) >= 0.9, where);
          assert.equal(getOpacity({ ...at, text: other }), 0, where);
        }
      });
    });
  });
});

test("the detector's number changes nothing but itself", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    const at = (detectorOrdinal: number) => {
      const current = { ...input.current, detectorOrdinal };
      return { ...input, current, showDetectorOrdinal: true };
    };
    const withoutNumber = { ...at(4), showDetectorOrdinal: false };
    [50, 62, 89, 102, 150].forEach((frame) => {
      const [four, seven] = [4, 7].map((ordinal) => {
        return drawShot({ frame, input: at(ordinal) }).replaceAll(
          `number: ${ordinal}`,
          "number:",
        );
      });
      assert.equal(four, seven, `${name} f${frame}`);
      const hidden = getTexts({ frame, input: withoutNumber });
      const shown = getTexts({ frame, input: at(4) });
      assert.equal(shown.length, hidden.length + 1, `${name} f${frame}`);
      assert.deepEqual(
        shown.filter(({ label }) => {
          return label !== "Detector table number: 4";
        }),
        hidden,
        `${name} f${frame}`,
      );
    });
  });
});

test("nothing changes from f102 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed", "tinyBox"] as const).forEach((name) => {
      const shot = { input: DRIFT_INPUTS[name], themeName };
      const settled = drawShot({ ...shot, frame: 102 });
      [108, 120, 150, 160, 167].forEach((frame) => {
        assert.equal(drawShot({ ...shot, frame }), settled, themeName);
      });
    });
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 20, 35, 47, 50, 51, 55, 78, 82, 101, 102, 150];
  const order = [...frames, ...[...frames].reverse(), 179, 42.5, 79.75, 30];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = DRIFT_INPUTS.tinyBox;
    const element = driftStage.makeElement({ frame, input });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("the described beats follow each other and name the real cues", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual(beats.map(prop("startFrame")), [12, 51, 78, 102, 114]);
});

test("the parts of the setup are in the picture before anybody sees them", () => {
  DRIFT_NAMES.forEach((name) => {
    const input = DRIFT_INPUTS[name];
    const [early, cue] = [0, 12].map((frame) => {
      const markup = driftStage.drawShot({ frame, input });
      return markup.match(/<(?:path|circle|rect|line|text)\b/gu) ?? [];
    });
    assert.ok(early.length > 3, name);
    assert.equal(early.length, cue.length, name);
  });
});
