import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  getDataValues,
  getLongitudeFromMarkup,
  getMarksFromMarkup,
  GLOBE_INPUTS,
  globeStage,
  TIMING_THEMES,
} from "./globeStage";
import type { Input } from "../FictionalConflictGlobe.schema";

const { draw } = globeStage;

/** The same case without words, which the sweep does not depend on. */
const QUIET: Input = { ...GLOBE_INPUTS.dateline, showLabels: false };

test("one still opening, one sweep and one exact landing in any theme", () => {
  TIMING_THEMES.forEach((themeName) => {
    const longitudes = Array.from({ length: 180 }, (_, frame) => {
      return getLongitudeFromMarkup(draw({ frame, input: QUIET, themeName }));
    });
    assert.equal(longitudes[30], 160, `${themeName}: still through f30`);
    assert.ok(longitudes[31] > 160, `${themeName}: moves on f31`);
    longitudes.slice(1).forEach((longitude, index) => {
      assert.ok(longitude >= longitudes[index], `${themeName} f${index + 1}`);
    });
    // Forty degrees over the dateline, not 320 the other way.
    const landing = longitudes.indexOf(200);
    assert.ok(landing > 0 && landing <= 120, `${themeName}: ${landing}`);
    if (themeName === "classic") {
      assert.equal(landing, 108);
    }
  });
});

test("only the newly visible case and its row are accented once", () => {
  TIMING_THEMES.forEach((themeName) => {
    const accented = Array.from({ length: 180 }, (_, frame) => {
      return getDataValues(
        draw({ frame, input: GLOBE_INPUTS.default, themeName }),
        "data-accented",
      );
    });
    const frames = accented.flatMap((ids, frame) => {
      return ids.length > 0 ? [frame] : [];
    });
    if (themeName === "classic") {
      assert.deepEqual([frames[0], frames[frames.length - 1]], [109, 119]);
    }
    assert.ok(frames.length > 0 && frames[frames.length - 1] < 150);
    assert.equal(frames[frames.length - 1] - frames[0], frames.length - 1);
    frames.forEach((frame) => {
      // The mark, its chip and its row.
      assert.deepEqual(accented[frame], Array(3).fill("scenario-c"));
    });
  });
});

test("nothing is accented when no case comes into view", () => {
  Array.from({ length: 60 }, (_, index) => {
    return 100 + index;
  }).forEach((frame) => {
    const markup = draw({ frame, input: GLOBE_INPUTS.dateline });
    assert.deepEqual(getDataValues(markup, "data-accented"), []);
  });
});

test("rows stay in place and say which cases are off view", () => {
  const getRows = (markup: string) => {
    return [
      ...markup.matchAll(/data-incident-label="([^"]*)" data-view="([^"]*)"/g),
    ].map(([, id, view]) => {
      return { id, view };
    });
  };
  const { incidents } = GLOBE_INPUTS.default;
  [30, 40, 60, 72, 90, 108, 150].forEach((frame) => {
    const markup = draw({ frame, input: GLOBE_INPUTS.default });
    const front = getMarksFromMarkup(markup).map(prop("id"));
    const rows = getRows(markup);
    assert.deepEqual(rows.map(prop("id")), incidents.map(prop("id")));
    rows.forEach(({ id, view }) => {
      assert.equal(view, front.includes(id) ? "front" : "off", `f${frame}`);
    });
    assert.equal(
      markup.split(">Off view<").length - 1,
      incidents.length - front.length,
      `f${frame}`,
    );
    incidents.forEach(({ label }, index) => {
      assert.match(
        markup,
        new RegExp(
          `<text[^>]*aria-label="${label}"[^>]*y="${145 + index * 100}"`,
        ),
      );
    });
  });
});

test("the total counts every supplied case, whatever faces the viewer", () => {
  [30, 72, 150].forEach((frame) => {
    [GLOBE_INPUTS.default, GLOBE_INPUTS.dateline, QUIET].forEach((input) => {
      const markup = draw({ frame, input });
      assert.match(markup, /aria-label="3"[^>]*y="45"/);
      assert.match(markup, /aria-label="Fictional situations"[^>]*y="45"/);
    });
  });
});
