import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawHabitat,
  getMarkedInk,
  getRoute,
  HABITAT_INPUT_NAMES,
  HABITAT_INPUTS,
  habitatStage,
  listTexts,
  type Shot,
} from "./habitatStage";

const { timingThemes } = habitatStage;
const { default: usual, implementedRoute, changed } = HABITAT_INPUTS;

/** Asserts that a text is there from its cue on, and never before it. */
function _assertCue({
  text,
  cue,
  ...shot
}: Omit<Shot, "frame"> & { text: string; cue: number }): void {
  timingThemes.forEach((themeName) => {
    [0, 14, cue - 1, cue - 0.25, cue, cue + 1, 150].forEach((frame) => {
      assert.equal(
        listTexts({ ...shot, frame, themeName }).includes(text),
        frame >= cue,
        `${themeName} ${text} f${frame}`,
      );
    });
  });
}

test("the areas after the change wait for the land that moves", () => {
  timingThemes.forEach((themeName) => {
    [0, 14, 60, 79, 97.75].forEach((frame) => {
      const words = listTexts({ frame, themeName }).join(" ");
      assert.doesNotMatch(words, /7\.4|12\.6/, `${themeName} f${frame}`);
    });
    const settled = listTexts({ frame: 98, themeName }).join(" ");
    assert.match(settled, /3 \+ 4 \+ 0\.4 = 7\.4/, themeName);
    assert.match(settled, /12\.6/, themeName);
  });
});

test("the patches and the land before the change are there from the start", () => {
  [14, 27, 150].forEach((frame) => {
    const texts = listTexts({ frame });
    ["Habitat patch A", "3", "Habitat patch B", "4", "Road barrier"].forEach(
      (text) => {
        assert.ok(texts.includes(text), `f${frame} ${text}`);
      },
    );
    assert.ok(texts.includes("3 + 4 = 7 ha"), `f${frame}`);
    assert.ok(texts.includes("13 ha"), `f${frame}`);
  });
});

test("the stage, the name and the size of the strip come with the decision", () => {
  _assertCue({ text: "Proposed", cue: 28 });
  _assertCue({ text: "Proposed habitat connection", cue: 28 });
  _assertCue({ text: "200 × 20", cue: 28 });
  _assertCue({ text: "Implemented", cue: 28, input: implementedRoute });
});

test("the crossing is named as it rises", () => {
  _assertCue({ text: "Designed crossing", cue: 58 });
});

test("words and the second band are whole on the frame they come", () => {
  const getFaintest = (shot: Readonly<Shot>): number => {
    const ink = getMarkedInk({
      markup: drawHabitat(shot),
      name: "data-land-band",
      value: "after",
    });
    assert.ok(ink.length > 0);
    return Math.min(
      ...ink.map(({ opacity }) => {
        return opacity;
      }),
    );
  };
  timingThemes.forEach((themeName) => {
    [usual, changed].forEach((input) => {
      [28, 58, 84, 98].forEach((frame) => {
        const markup = drawHabitat({ frame, input, themeName });
        listWordOpacities(markup).forEach(({ label, opacity }) => {
          const where = `${themeName} f${frame} ${label}`;
          assert.ok(opacity >= 0.9, `${where} ${opacity}`);
        });
      });
    });
    const [first, last] = [80, 150].map((frame) => {
      return getFaintest({ frame, themeName });
    });
    assert.ok(first >= 0.9 * last, `${themeName} second band ${first}`);
  });
});

test("the hand is on the control when the stage is set", () => {
  timingThemes.forEach((themeName) => {
    const [control, hand] = ["data-plan-control", "data-plan-hand"].map(
      (name) => {
        const markup = drawHabitat({ frame: 28, themeName });
        return getUnion(getMarkedInk({ markup, name }))!;
      },
    );
    const center = {
      x: (hand.left + hand.right) / 2,
      y: (hand.top + hand.bottom) / 2,
    };
    assert.ok(
      center.x > control.left &&
        center.x < control.right &&
        center.y > control.top &&
        center.y < control.bottom,
      themeName,
    );
  });
});

test("the strip is laid from its real start to the other patch by f57", () => {
  [usual, changed].forEach((input) => {
    const isReversed = input === changed;
    const [start, end] = isReversed ? [720, 240] : [240, 720];
    timingThemes.forEach((themeName) => {
      [0, 20, 28].forEach((frame) => {
        const markup = drawHabitat({ frame, input, themeName });
        assert.deepEqual(getRoute(markup), [], `${themeName} f${frame}`);
      });
      const fronts = getQuarterFrames({ from: 29, to: 57 }).map((frame) => {
        const route = getRoute(drawHabitat({ frame, input, themeName }));
        assert.ok(route.length > 1, `${themeName} f${frame}`);
        assert.equal(route[0].x, start, `${themeName} f${frame}`);
        assert.ok(
          route.every(({ y }) => {
            return y === 300;
          }),
          `${themeName} f${frame} lies on the ground`,
        );
        return Math.abs(route.at(-1)!.x - start);
      });
      fronts.slice(1).forEach((front, index) => {
        assert.ok(front >= fronts[index] - 1e-6, `${themeName} goes back`);
      });
      assert.ok(fronts[0] < 400, `${themeName} is laid step by step`);
      assert.equal(fronts.at(-1), Math.abs(end - start), themeName);
    });
  });
});

test("the deck rises from f58 to f79 and the road shows on both sides", () => {
  timingThemes.forEach((themeName) => {
    const heights = getQuarterFrames({ from: 57, to: 80 }).map((frame) => {
      return getRoute(drawHabitat({ frame, themeName }))[2].y;
    });
    assert.equal(heights[0], 300, themeName);
    heights.slice(1).forEach((height, index) => {
      assert.ok(height <= heights[index] + 1e-6, `${themeName} sinks`);
    });
    const markup = drawHabitat({ frame: 79, themeName });
    assert.equal(getRoute(markup)[2].y, 250, themeName);
    const [road, gap] = ["data-road", "data-road-gap"].map((name) => {
      return getUnion(getMarkedInk({ markup, name }))!;
    });
    assert.ok(gap.top - road.top >= 20, `${themeName} over the deck`);
    assert.ok(road.bottom - gap.bottom >= 40, `${themeName} under the deck`);
  });
});

test("the second band shows up at f80 and its new land grows until f98", () => {
  timingThemes.forEach((themeName) => {
    const getMoved = (frame: number): number => {
      const markup = drawHabitat({ frame, themeName });
      const moved = getUnion(getMarkedInk({ markup, name: "data-moved-land" }));
      return moved ? moved.right - moved.left : 0;
    };
    [14, 60, 79.75].forEach((frame) => {
      const markup = drawHabitat({ frame, themeName });
      const name = "data-land-band";
      assert.ok(getMarkedInk({ markup, name, value: "before" }).length > 0);
      assert.equal(getMarkedInk({ markup, name, value: "after" }).length, 0);
    });
    const widths = getQuarterFrames({ from: 80, to: 98 }).map(getMoved);
    widths.slice(1).forEach((width, index) => {
      assert.ok(width >= widths[index] - 1e-6, `${themeName} shrinks`);
    });
    assert.ok(Math.abs(getMoved(98) - 17.92) < 0.01, themeName);
  });
});

test("the traveler and its label set out together at f84, along the strip", () => {
  const read = (shot: Readonly<Shot>) => {
    const markup = drawHabitat(shot);
    const name = "data-illustrative-traversal";
    const traveler = getUnion(getMarkedInk({ markup, name }));
    return traveler && (traveler.left + traveler.right) / 2;
  };
  [implementedRoute, changed].forEach((input) => {
    const start = input === changed ? 720 : 240;
    _assertCue({ text: "Illustrative route only", cue: 84, input });
    timingThemes.forEach((themeName) => {
      assert.equal(read({ frame: 83.75, input, themeName }), undefined);
      const steps = getQuarterFrames({ from: 84, to: 112 }).map((frame) => {
        return Math.abs(read({ frame, input, themeName })! - start);
      });
      assert.ok(steps[0] < 1, `${themeName} starts at the patch`);
      steps.slice(1).forEach((step, index) => {
        assert.ok(step >= steps[index] - 1e-6, `${themeName} turns back`);
      });
      assert.ok(Math.abs(steps.at(-1)! - 480) < 1, `${themeName} arrives`);
    });
  });
  [84, 100, 150].forEach((frame) => {
    assert.equal(read({ frame }), undefined, `default f${frame}`);
    assert.ok(!listTexts({ frame }).includes("Illustrative route only"));
  });
});

test("a hidden land balance has no band and no areas of the region", () => {
  [20, 90, 150].forEach((frame) => {
    const input = { ...usual, showLandBalance: false };
    const markup = drawHabitat({ frame, input });
    assert.equal(getMarkedInk({ markup, name: "data-land-band" }).length, 0);
    const texts = listTexts({ frame, input });
    ["Habitat area", "Other land", "3 + 4 = 7 ha", "= 20 ha"].forEach(
      (text) => {
        assert.ok(!texts.includes(text), `f${frame} ${text}`);
      },
    );
    assert.ok(texts.includes("ha"), "the patches keep their unit");
  });
});

test("the picture is settled from f112 to the loop fade", () => {
  HABITAT_INPUT_NAMES.forEach((name) => {
    const input = HABITAT_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawHabitat({ frame: 112, input, themeName });
      [120, 138, 150].forEach((frame) => {
        assert.equal(
          drawHabitat({ frame, input, themeName }),
          settled,
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});
