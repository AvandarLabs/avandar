/** Band, reference and interpretation follow each other at every tempo. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeVideoMotionFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import { getMarkedShapes } from "../../RevisionRestore/__tests__/SvgInk";
import { getFrames } from "../../RevisionRestore/__tests__/themeStage";
import { getUncertaintyMomentFromMotion } from "../getUncertaintyMomentFromMotion";
import {
  drawUncertainty,
  getAxisX,
  getUncertaintyInk,
  INPUTS,
  makeUncertaintyElement,
} from "./uncertaintyStage";
import {
  FINISHING_THEME_NAMES,
  getUncertaintyMotionTokens,
  THEME_NAMES,
} from "./uncertaintyThemes";

type Options = Parameters<typeof getUncertaintyInk>[0];

/** How far a hand-drawn line may stray from the edge it follows. */
const STRAY = 1.5;

/** The box around everything painted under one marker. */
function _getBounds({ marker, ...options }: Options & { marker: string }) {
  const shapes = getMarkedShapes({ ink: getUncertaintyInk(options), marker });
  return shapes.length === 0
    ? undefined
    : {
        left: Math.min(
          ...shapes.map(({ left }) => {
            return left;
          }),
        ),
        right: Math.max(
          ...shapes.map(({ right }) => {
            return right;
          }),
        ),
        top: Math.min(
          ...shapes.map(({ top }) => {
            return top;
          }),
        ),
        bottom: Math.max(
          ...shapes.map(({ bottom }) => {
            return bottom;
          }),
        ),
      };
}

/** How strongly one text is painted, 0 where it is not. */
function _getStrength({
  label,
  ...options
}: Options & { label: string }): number {
  return (
    getUncertaintyInk(options).labels.find(propEq("label", label))?.opacity ?? 0
  );
}

/** How far a theme's own lines stray from a straight one. */
function _getSlack(themeName: string): number {
  return themeName.endsWith("-lines") ? 2 * STRAY : 1e-6;
}

/** Where the default input's bounds stand. */
const BOUNDS = { left: getAxisX({ value: 3 }), right: getAxisX({ value: 8 }) };

const NAME = INPUTS.default.reference!.label;
const SENTENCE = INPUTS.default.interpretation;
/** All that waits for the band or the blade, by the text it paints. */
const WAITING_LABELS = ["3", "8", INPUTS.default.interval.label, NAME, "6"];

/** Asserts that both moves land on their own frame, and not before. */
function _assertLandings(themeName: string): void {
  const motion = makeVideoMotionFromTokens(
    getUncertaintyMotionTokens(themeName),
  );
  // No tempo stretches a move back over what comes before it.
  assert.equal(getUncertaintyMomentFromMotion({ motion, frame: 38 }).unfold, 0);
  assert.equal(
    getUncertaintyMomentFromMotion({ motion, frame: 86 }).bladeProgress,
    0,
  );
  const band = _getBounds({ frame: 86, themeName, marker: "interval-band" })!;
  assert.ok(Math.abs(band.left - BOUNDS.left) <= STRAY + 1e-6);
  assert.ok(Math.abs(band.right - BOUNDS.right) <= STRAY + 1e-6);
  const blade = { themeName, marker: "reference-blade" };
  assert.deepEqual(
    _getBounds({ ...blade, frame: 111 }),
    _getBounds({ ...blade, frame: 150 }),
  );
  if (_getSlack(themeName) < STRAY) {
    const early = _getBounds({
      frame: 85,
      themeName,
      marker: "interval-band",
    })!;
    assert.ok(early.left > band.left + 1e-6, "the band lands before f86");
    assert.ok(early.right < band.right - 1e-6, "the band lands before f86");
    const [before, landed] = [110, 111].map((frame) => {
      return _getBounds({ ...blade, frame })!.bottom;
    });
    assert.ok(before < landed - 1e-6, "the blade lands before f111");
  }
}

/** Asserts that each part waits for the one before it, then is all there. */
function _assertOrder(themeName: string): void {
  const marker = "reference-blade";
  const opening = getUncertaintyInk({ frame: 38, themeName });
  opening.labels
    .filter(({ opacity }) => {
      return opacity > 0;
    })
    .forEach(({ label, opacity }) => {
      assert.equal(opacity, 1, `${label} is still fading in at f38`);
    });
  assert.equal(_getStrength({ frame: 38, themeName, label: "5" }), 1);
  [38, 60, 86].forEach((frame) => {
    assert.equal(_getBounds({ frame, themeName, marker }), undefined);
    assert.equal(_getStrength({ frame, themeName, label: NAME }), 0);
  });
  getFrames({ from: 86.25, to: 111, step: 0.25 }).forEach((frame) => {
    const blade = _getBounds({ frame, themeName, marker });
    const length = blade ? blade.bottom - blade.top : 0;
    [NAME, "6"].forEach((label) => {
      assert.equal(
        _getStrength({ frame, themeName, label }) > 0,
        length > 0,
        `f${frame}: ${label} on a blade ${length} long`,
      );
    });
  });
  WAITING_LABELS.forEach((label) => {
    assert.equal(_getStrength({ frame: 111, themeName, label }), 1, label);
  });
  [87, 100, 111, 111.75].forEach((frame) => {
    assert.equal(_getStrength({ frame, themeName, label: SENTENCE }), 0);
  });
  assert.equal(_getStrength({ frame: 112, themeName, label: SENTENCE }), 1);
}

/** Asserts that a bound is only named once its tick stands on it. */
function _assertNamesWait(themeName: string): void {
  getFrames({ from: 60, to: 90, step: 0.25 }).forEach((frame) => {
    const options = { frame, themeName };
    const ticks = { "lower-endpoint": 3, "upper-endpoint": 8 };
    Object.entries(ticks).forEach(([marker, value]) => {
      if (_getStrength({ ...options, label: String(value) }) === 0) {
        return;
      }
      const tick = _getBounds({ ...options, marker })!;
      const distance = (tick.left + tick.right) / 2 - getAxisX({ value });
      assert.ok(
        Math.abs(distance) <= STRAY,
        `f${frame}: ${value} is named ${distance} away from its tick`,
      );
    });
  });
}

/** Asserts that no move or fade ever backs up or passes its end. */
function _assertOneWay(themeName: string): void {
  // A hand-drawn line changes a little as it is drawn.
  const slack = _getSlack(themeName);
  getFrames({ from: 37.75, to: 112, step: 0.25 }).reduce(
    (previous, frame) => {
      const options = { frame, themeName };
      const band = _getBounds({ ...options, marker: "interval-band" });
      const blade = _getBounds({ ...options, marker: "reference-blade" });
      if (band) {
        assert.ok(band.left >= BOUNDS.left - slack, `f${frame}`);
        assert.ok(band.right <= BOUNDS.right + slack, `f${frame}`);
      }
      const size = {
        width: band ? band.right - band.left : 0,
        height: blade ? blade.bottom - blade.top : 0,
        strengths: WAITING_LABELS.map((label) => {
          return _getStrength({ ...options, label });
        }),
      };
      assert.ok(size.width >= previous.width - slack, `band f${frame}`);
      assert.ok(size.height >= previous.height - slack, `blade f${frame}`);
      size.strengths.forEach((strength, index) => {
        assert.ok(
          strength >= (previous.strengths[index] ?? 0) && strength <= 1,
          `${WAITING_LABELS[index]} f${frame}: ${strength}`,
        );
      });
      return size;
    },
    { width: 0, height: 0, strengths: Array<number>() },
  );
}

THEME_NAMES.forEach((themeName) => {
  test(`the band lands on f86 and the blade on f111 under ${themeName}`, () => {
    _assertLandings(themeName);
  });

  test(`reference and interpretation wait their turn under ${themeName}`, () => {
    _assertOrder(themeName);
  });

  test(`no bound is named before its tick is there under ${themeName}`, () => {
    _assertNamesWait(themeName);
  });

  test(`moves and fades never back up or pass their ends under ${themeName}`, () => {
    _assertOneWay(themeName);
  });
});

test("a fast theme shortens both moves by leaving later", () => {
  const getWidth = (options: Options) => {
    const band = _getBounds({ ...options, marker: "interval-band" });
    return band ? band.right - band.left : 0;
  };
  assert.ok(getWidth({ frame: 53 }) > 0);
  assert.equal(getWidth({ frame: 53, themeName: "fast-tempo" }), 0);
  assert.ok(getWidth({ frame: 58, themeName: "fast-tempo" }) > 0);
  const getHeight = (options: Options) => {
    const blade = _getBounds({ ...options, marker: "reference-blade" });
    return blade ? blade.bottom - blade.top : 0;
  };
  assert.ok(getHeight({ frame: 94 }) > 0);
  assert.equal(getHeight({ frame: 94, themeName: "fast-tempo" }), 0);
  assert.ok(getHeight({ frame: 98, themeName: "fast-tempo" }) > 0);
});

test("everything that fades in follows the theme's reveal", () => {
  ["classic", "slow-tempo", "fast-tempo", "slow-straight-reveal"].forEach(
    (themeName) => {
      const { reveal, scale } = makeVideoMotionFromTokens(
        getUncertaintyMotionTokens(themeName),
      );
      const cues: Array<[string, number]> = [
        [INPUTS.default.estimate.label, 12],
        ["3", 86],
        ["8", 86],
        [INPUTS.default.interval.label, 86],
        // The reference's name comes with its blade.
        [NAME, 111 - Math.min(25, scale(25))],
      ];
      cues.forEach(([label, at]) => {
        [0.5, 2, 6, 12, 20].forEach((delay) => {
          const actual = _getStrength({ frame: at + delay, themeName, label });
          assert.ok(
            Math.abs(actual - reveal(at + delay, at)) < 1e-6,
            `${themeName} ${label} f${at + delay}: ${actual}`,
          );
        });
      });
    },
  );
});

test("the reference-9 sentence reads at full strength on f112", () => {
  const { interpretation } = INPUTS["reference 9"];
  const options = { inputName: "reference 9", label: interpretation };
  assert.equal(_getStrength({ ...options, frame: 111 }), 0);
  assert.equal(_getStrength({ ...options, frame: 112 }), 1);
});

FINISHING_THEME_NAMES.forEach((themeName) => {
  test(`everything is fully there from f112 to the loop fade under ${themeName}`, () => {
    const fadeAt = 180 - getUncertaintyMotionTokens(themeName).loopFade.graphic;
    ["default", "changed"].forEach((inputName) => {
      const options = { frame: 112, inputName, themeName };
      const { labels, shapes } = getUncertaintyInk(options);
      const texts = labels.map(({ label }) => {
        return label;
      });
      assert.ok(texts.includes(INPUTS[inputName].interpretation), inputName);
      assert.ok(texts.includes(INPUTS[inputName].reference!.label), inputName);
      [...labels, ...shapes].forEach((ink) => {
        assert.equal(ink.opacity, 1, `${inputName}: ${JSON.stringify(ink)}`);
      });
      const held = drawUncertainty(options);
      [113, 118, 124, 131, 138, 144, fadeAt - 1, fadeAt].forEach((frame) => {
        assert.equal(
          drawUncertainty({ frame, inputName, themeName }),
          held,
          `${inputName} f${frame}`,
        );
      });
    });
  });
});

/** Forward, backward and scattered seeks across every cue. */
const SEEKS = [
  12, 36, 38, 60, 83.5, 86, 87, 111, 112, 150, 179, 112, 111, 86, 43, 0, 120,
  70.25, 167, 38, 86.75,
];

test("one mounted clip seeks to the same picture as a fresh drawing", async (context) => {
  const clip = mountReportInDom(context);
  const visits = ["classic", "slow-tempo", "wildest-lines"].flatMap(
    (themeName) => {
      return ["default", "changed", "longest words"].flatMap((inputName) => {
        return SEEKS.map((frame) => {
          return { themeName, inputName, frame };
        });
      });
    },
  );
  await visits.reduce(async (previous, visit) => {
    await previous;
    const element = makeUncertaintyElement(visit);
    assert.equal(
      await clip.draw(element),
      await clip.drawFresh(element),
      JSON.stringify(visit),
    );
  }, Promise.resolve());
});
