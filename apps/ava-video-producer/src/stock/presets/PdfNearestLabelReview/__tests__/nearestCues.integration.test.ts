import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../PdfNearestLabelReview.metadata";
import {
  getOpacity,
  getPagePoint,
  getTexts,
  NEAREST_INPUTS,
  NEAREST_NAMES,
  nearestStage,
} from "./nearestStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../PdfNearestLabelReview.schema";

const { drawShot, getMarkedInk, getMarkedBox, timingThemes } = nearestStage;
const VERDICT = "Ambiguous association";
const OPEN = "Unresolved review";
const RESULT_LABELS = [
  "Reviewed assignment",
  "Source figure",
  "Source coordinates",
];
/** What the preset says of a choice, of a doubt or of a result. */
const LATER_MARKS = [
  "data-review-choice",
  "data-unresolved-bracket",
  "data-extracted-row",
  "data-chosen-outline",
];

function _getLengths(shot: Readonly<Shot<Input> & Readonly<{ input: Input }>>) {
  return shot.input.labels.map(({ id }) => {
    const box = getMarkedBox({
      ...shot,
      name: "data-distance-guide",
      value: id,
    });
    return box ? Math.hypot(box.right - box.left, box.bottom - box.top) : 0;
  });
}

test("the page is empty before f12, and figure and names are read by f28", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      const shot = { frame, input };
      assert.deepEqual(getTexts(shot), [], `${name} f${frame}`);
      ["data-source-figure", "data-label-anchor", "data-key-badge"].forEach(
        (mark) => {
          assert.deepEqual(getMarkedInk({ ...shot, name: mark }), [], name);
        },
      );
    });
    timingThemes.forEach((themeName) => {
      const shot = { frame: 28, input, themeName };
      const texts = [input.figure.text, ...input.labels.map(prop("text"))];
      texts.forEach((text) => {
        assert.ok(getOpacity({ ...shot, text }) >= 0.9, `${name} ${text}`);
      });
      assert.deepEqual(_getLengths(shot), [0, 0], name);
    });
  });
});

test("both names look alike until the verdict is given", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    [14, 28, 45, 60, 94].forEach((frame) => {
      const getLooks = (mark: string) => {
        return input.labels.map(({ id }) => {
          return getMarkedInk({ frame, input, name: mark, value: id }).map(
            ({ color, opacity, left, right }) => {
              return { color, opacity, width: Math.round(right - left) };
            },
          );
        });
      };
      const [first, second] = getLooks("data-candidate-label");
      assert.ok(first.length > 0, `${name} f${frame}`);
      assert.deepEqual(first, second, `${name} f${frame}`);
      const colors = getLooks("data-distance-guide").map((ink) => {
        return new Set(ink.map(prop("color")));
      });
      assert.deepEqual(colors[0], colors[1], `${name} f${frame}`);
    });
  });
});

test("both distances grow together from f29 and are measured at f60", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const shot = { input, themeName };
      const where = `${name} ${themeName}`;
      assert.deepEqual(_getLengths({ ...shot, frame: 28.75 }), [0, 0], where);
      const guide = getMarkedInk({
        ...shot,
        frame: 29,
        name: "data-distance-guide",
      });
      assert.ok(guide.length > 0, where);
      const settled = _getLengths({ ...shot, frame: 60 });
      assert.deepEqual(_getLengths({ ...shot, frame: 94 }), settled, where);
      const numbers = getTexts({ ...shot, frame: 60 }).filter(({ label }) => {
        return label.startsWith("≈");
      });
      assert.equal(numbers.length, input.showDistanceValues ? 2 : 0, where);
      numbers.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, where);
      });
    });
  });
  const input = NEAREST_INPUTS.default;
  const whole = _getLengths({ frame: 60, input });
  getQuarterFrames({ from: 29, to: 60 }).reduce((last, frame) => {
    const [west, east] = _getLengths({ frame, input }).map((length, index) => {
      return length / whole[index];
    });
    assert.ok(Math.abs(west - east) <= 0.03, `f${frame} is together`);
    assert.ok(west >= last - 1e-6, `f${frame} never shrinks`);
    return west;
  }, 0);
});

test("the distances end at the authored places", () => {
  NEAREST_NAMES.forEach((name) => {
    const { figure, labels } = NEAREST_INPUTS[name];
    const markup = drawShot({ frame: 94, input: NEAREST_INPUTS[name] });
    const guides = [
      ...markup.matchAll(
        /<g data-distance-guide="[^"]*"><line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"/gu,
      ),
    ].map((match) => {
      return match.slice(1).map(Number);
    });
    const from = getPagePoint(figure);
    assert.equal(guides.length, 2, name);
    guides.forEach(([x1, y1, x2, y2], index) => {
      const to = getPagePoint(labels[index]);
      [x1 - from.x, y1 - from.y, x2 - to.x, y2 - to.y].forEach((error) => {
        assert.ok(Math.abs(error) < 1e-6, `${name} ${index}`);
      });
    });
  });
});

test("the ratio is compared from f61 on, without a verdict until f95", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const shot = { input, themeName };
      const where = `${name} ${themeName}`;
      const text = "Distance ratio";
      assert.equal(getOpacity({ ...shot, frame: 60.75, text }), 0, where);
      const shown = getOpacity({ ...shot, frame: 74, text });
      assert.equal(shown >= 0.9, input.showDistanceValues, where);
      [60, 74, 94, 94.75].forEach((frame) => {
        [VERDICT, OPEN, ...RESULT_LABELS, input.copy.result].forEach((said) => {
          if (said !== input.copy.context) {
            assert.equal(getOpacity({ ...shot, frame, text: said }), 0, where);
          }
        });
        LATER_MARKS.forEach((mark) => {
          assert.deepEqual(getMarkedInk({ ...shot, frame, name: mark }), []);
        });
      });
    });
  });
});

test("the verdict is there at f95, and only where the call is too close", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    timingThemes.forEach((themeName) => {
      [95, 113, 150].forEach((frame) => {
        const seen = getOpacity({ frame, input, themeName, text: VERDICT });
        assert.equal(seen >= 0.9, name !== "clearButFarther", name);
      });
    });
  });
});

test("the choice comes after the verdict and all of the result by f113", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    const isOpen = input.reviewedLabelId === null;
    timingThemes.forEach((themeName) => {
      const where = `${name} ${themeName}`;
      const shot = { input, themeName };
      LATER_MARKS.forEach((mark) => {
        const early = getMarkedInk({ ...shot, frame: 95, name: mark });
        assert.deepEqual(early, [], where);
      });
      const getInk = (mark: string) => {
        return getMarkedInk({ ...shot, frame: 113, name: mark });
      };
      assert.equal(getInk("data-review-choice").length > 0, !isOpen, where);
      assert.equal(getInk("data-chosen-outline").length > 0, !isOpen, where);
      assert.equal(getInk("data-unresolved-bracket").length > 0, isOpen, where);
      const chosen = input.labels.find(({ id }) => {
        return id === input.reviewedLabelId;
      });
      const panel = getUnion(getInk("data-extracted-row"))!;
      const inPanel = getTexts({ ...shot, frame: 113 }).filter((text) => {
        return text.left > panel.left && text.top > panel.top;
      });
      const { x, y } = input.figure;
      [
        ...RESULT_LABELS,
        chosen?.text ?? OPEN,
        input.figure.text,
        `≈ ${x.toPrecision(4)}, ${y.toPrecision(4)}`,
      ].forEach((text) => {
        const seen = inPanel.find(({ label }) => {
          return label === text;
        });
        assert.ok(seen && seen.opacity >= 0.9, `${where} ${text}`);
      });
      assert.ok(
        getOpacity({ ...shot, frame: 113, text: input.copy.result }) >= 0.9,
      );
    });
  });
});

test("the line of the choice leaves the chosen name and ends at the result", () => {
  (["default", "changed", "clearButFarther", "dense"] as const).forEach(
    (name) => {
      const input = NEAREST_INPUTS[name];
      const id = input.reviewedLabelId!;
      const at = (frame: number) => {
        return getMarkedBox({ frame, input, name: "data-review-choice" });
      };
      const card = getMarkedBox({
        frame: 113,
        input,
        name: "data-candidate-label",
        value: id,
      })!;
      const other = getMarkedBox({
        frame: 113,
        input,
        name: "data-candidate-label",
        value: input.labels.find((label) => {
          return label.id !== id;
        })!.id,
      })!;
      const panel = getMarkedBox({
        frame: 113,
        input,
        name: "data-extracted-row",
      })!;
      const line = at(113)!;
      assert.ok(line.top > card.top && line.top < card.bottom, name);
      assert.ok(line.bottom > panel.top && line.bottom < panel.bottom, name);
      assert.ok(line.right <= 950, name);
      assert.ok(line.left >= other.right - 4, name);
      assert.ok(at(100)!.bottom < line.bottom, `${name} is drawn`);
    },
  );
});

test("hidden numbers leave the lines, the verdict and the result as they are", () => {
  const input = NEAREST_INPUTS.default;
  const hidden = { ...input, showDistanceValues: false };
  [60, 94, 113, 150].forEach((frame) => {
    ["data-distance-guide", "data-review-choice", "data-key-badge"].forEach(
      (name) => {
        assert.deepEqual(
          getMarkedInk({ frame, input: hidden, name }),
          getMarkedInk({ frame, input, name }),
        );
      },
    );
    const texts = new Set(
      getTexts({ frame, input: hidden }).map(prop("label")),
    );
    const gone = getTexts({ frame, input }).filter(({ label }) => {
      return !texts.has(label);
    });
    const wanted = ["≈ 15.1", "≈ 15.5", "Distance ratio", "≈ 0.975"];
    assert.deepEqual(
      gone.map(prop("label")).sort(),
      (frame === 60 ? wanted.slice(0, 2) : wanted).sort(),
    );
  });
});

test("a threshold met exactly is too close, and an empty ID is a choice", () => {
  const input: Input = {
    ...NEAREST_INPUTS.default,
    labels: [
      { id: "", text: "Near", x: 54, y: 50 },
      { id: "far", text: "Far", x: 55, y: 50 },
    ],
    reviewedLabelId: "",
    ambiguityThreshold: 0.8,
  };
  const shot = { frame: 150, input };
  assert.ok(getOpacity({ ...shot, text: VERDICT }) >= 0.9);
  assert.ok(getMarkedInk({ ...shot, name: "data-review-choice" }).length > 0);
  assert.equal(getOpacity({ ...shot, text: OPEN }), 0);
  const above = { ...input, ambiguityThreshold: 0.8001 };
  assert.equal(getOpacity({ frame: 150, input: above, text: VERDICT }), 0);
});

test("two names in one place share one point and have two leaders", () => {
  (["dense", "onePlace"] as const).forEach((name) => {
    const markup = drawShot({ frame: 60, input: NEAREST_INPUTS[name] });
    const count = (mark: string): number => {
      return markup.split(`data-${mark}=`).length - 1;
    };
    assert.equal(count("label-anchor"), 1, name);
    assert.equal(count("label-leader"), 2, name);
  });
});

test("nothing changes from f114 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    (["default", "unresolved"] as const).forEach((name) => {
      const shot = { input: NEAREST_INPUTS[name], themeName };
      const settled = drawShot({ ...shot, frame: 114 });
      [120, 150, 160, 167].forEach((frame) => {
        assert.equal(drawShot({ ...shot, frame }), settled, themeName);
      });
    });
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 28, 35, 50, 60, 74, 94, 95, 98, 102, 106, 113, 150];
  const order = [...frames, ...[...frames].reverse(), 179, 42.5, 104.75, 30];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = NEAREST_INPUTS.default;
    const element = nearestStage.makeElement({ frame, input });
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
  assert.deepEqual(beats.map(prop("startFrame")), [12, 29, 61, 95, 114]);
});

test("the parts of the setup are in the picture before anybody sees them", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    const [early, cue] = [0, 12].map((frame) => {
      const markup = nearestStage.drawShot({ frame, input });
      return markup.match(/<(?:path|circle|rect|line|text)\b/gu) ?? [];
    });
    assert.ok(early.length > 3, name);
    assert.equal(early.length, cue.length, name);
  });
});
