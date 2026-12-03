import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStatusProgressFromFrame } from "../graphics-interface/StatusCycle/getStatusProgressFromFrame";
import { stockContracts } from "../registry/stockContracts";
import {
  getInterfaceReport,
  getInterfaceSource,
  renderInterface,
} from "./interfaceSlots.fixtures";

function _getSource({
  font = "figtreeStudio",
  line = "#234567ff",
  accent = "#123456ff",
  accentAlt = "#123456ff",
  wash = 0.08,
  washScale = 1,
  dimmed = 0.4,
  outline = 1,
  hairline = 1,
  checkWidth = 2,
} = {}) {
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(font),
    inner: {
      patches: [
        {
          components: { Check: { defaultProps: { strokeWidth: checkWidth } } },
          other: {
            video: {
              semantic: {
                color: { line, accent, accentAlt },
                stroke: { outline, hairline },
                alpha: { wash, washScale, dimmed },
                sketch: {
                  shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                },
              },
            },
          },
        },
      ],
    },
  });
}

function _getRoughIds(
  preset: "status-cycle" | "stagger-cards",
  input: unknown,
  source = _getSource(),
) {
  const report = getInterfaceReport(preset, input, source);
  return {
    report,
    ids: report.issues
      .filter((issue) => {
        return (
          issue.reason === "unsupported-geometry" &&
          issue.field === "sketch.shape"
        );
      })
      .map(prop("slotId"))
      .sort(),
  };
}

const STATUS_INPUT = stockContracts["status-cycle"].defaultInput;
const CARD_INPUT = {
  ...stockContracts["stagger-cards"].defaultInput,
  cards: [
    {
      ...stockContracts["stagger-cards"].defaultInput.cards[0],
      color: "$color.accentAlt",
    },
  ],
  showChecks: false,
};

test("visible status rough connectors and dial reject only their dependent slots", () => {
  const { report, ids } = _getRoughIds("status-cycle", STATUS_INPUT);
  assert.equal(report.ok, false);
  assert.deepEqual(ids, [
    "displayCopy.runStatus",
    "states.0.timeline",
    "states.1.timeline",
  ]);
  assert.ok(report.layouts["states.2.timeline"]);
  assert.ok(report.layouts.progress);
  assert.ok(report.layouts["displayCopy.sampleTask"]);
});

test("a transparent connector does not reject an absent line relation", () => {
  const source = _getSource({ line: "#23456700", accent: "#12345600" });
  const { report, ids } = _getRoughIds("status-cycle", STATUS_INPUT, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(ids, []);
  assert.ok(report.layouts["states.0.timeline"]);
});

test("an invisible dial outline still has visible rough fill and reserves no-progress summaries", () => {
  const input = {
    ...STATUS_INPUT,
    showProgress: false,
    states: [STATUS_INPUT.states[0], STATUS_INPUT.states[2]],
  };
  const options = { line: "#23456700", outline: 0, checkWidth: 0 };
  const { report, ids } = _getRoughIds(
    "status-cycle",
    input,
    _getSource(options),
  );
  assert.equal(report.ok, false);
  assert.deepEqual(ids, [
    "displayCopy.runStatus",
    "displayCopy.sampleTask",
    "progress",
  ]);
  const markup = renderInterface(
    "status-cycle",
    input,
    _getSource({ ...options, font: "arial" }),
    150,
  );
  const dial = markup.match(
    /<g fill-opacity="0.035" data-rough-shape="2">([\s\S]*?)<\/g>/,
  )?.[1];
  assert.ok(dial);
  assert.match(dial, /fill="#123456ff"/);
});

test("no-progress dial clearance accepts paint absent throughout the loop", () => {
  const input = { ...STATUS_INPUT, showProgress: false };
  const source = _getSource({ line: "#23456700", accent: "#12345600" });
  const { report, ids } = _getRoughIds("status-cycle", input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(ids, []);
});

test("a later rough completion check remains visible when circle paint is disabled", () => {
  const source = _getSource({ line: "#23456700", washScale: 0 });
  const { report, ids } = _getRoughIds("status-cycle", STATUS_INPUT, source);
  assert.equal(report.ok, false);
  assert.deepEqual(ids, ["displayCopy.runStatus"]);
});

test("card completion fill can paint later even with checks and outline hidden", () => {
  const options = { wash: 0.25, washScale: 2, dimmed: 0 };
  const { report, ids } = _getRoughIds(
    "stagger-cards",
    CARD_INPUT,
    _getSource(options),
  );
  assert.equal(report.ok, false);
  assert.deepEqual(ids, ["cards.0.detail"]);
  const source = _getSource({ ...options, font: "arial" });
  const initial = renderInterface("stagger-cards", CARD_INPUT, source, 0);
  const complete = renderInterface("stagger-cards", CARD_INPUT, source, 150);
  assert.match(
    initial,
    /<g fill-opacity="0" stroke-opacity="0" data-rough-shape="2">/,
  );
  const circle = complete.match(
    /<g fill-opacity="0.5" stroke-opacity="0" data-rough-shape="2">([\s\S]*?)<\/g>/,
  )?.[1];
  assert.ok(circle);
  assert.match(circle, /fill="#123456ff"/);
});

test("card completion outline alone keeps the rough neighbor visible", () => {
  const { report, ids } = _getRoughIds(
    "stagger-cards",
    CARD_INPUT,
    _getSource({ wash: 0, dimmed: 0.4 }),
  );
  assert.equal(report.ok, false);
  assert.deepEqual(ids, ["cards.0.detail"]);
});

test("card completion can be fully absent when checks and both circle paints are disabled", () => {
  const { report, ids } = _getRoughIds(
    "stagger-cards",
    CARD_INPUT,
    _getSource({ wash: 0, dimmed: 0 }),
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(ids, []);
});

test("visible card checks still reject when the circle itself is invisible", () => {
  const input = { ...CARD_INPUT, showChecks: true };
  const { report, ids } = _getRoughIds(
    "stagger-cards",
    input,
    _getSource({ wash: 0, dimmed: 0 }),
  );
  assert.equal(report.ok, false);
  assert.deepEqual(ids, ["cards.0.detail"]);
});

test("a fully transparent resolved card color disables every rough completion paint", () => {
  const { report, ids } = _getRoughIds(
    "stagger-cards",
    { ...CARD_INPUT, showChecks: true },
    _getSource({ accentAlt: "#12345600" }),
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(ids, []);
});

(["status-cycle", "stagger-cards"] as const).forEach((preset) => {
  test(`${preset} classic admission and direct SSR still allow visible rough neighbors`, () => {
    const input = stockContracts[preset].defaultInput;
    const source = _getSource({ font: "arial" });
    assert.equal(getInterfaceReport(preset, input, source).ok, true);
    assert.match(
      renderInterface(preset, input, source, 150),
      /data-rough-shape="2"/,
    );
  });
});

test("zero-width status outlines and connectors do not invent visible rough paint", () => {
  const source = _getSource({ accent: "#12345600", outline: 0, hairline: 0 });
  const { report, ids } = _getRoughIds("status-cycle", STATUS_INPUT, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(ids, []);
});

test("two-state status still paints a transient rough processing spinner", () => {
  const input = {
    ...STATUS_INPUT,
    showProgress: false,
    states: [STATUS_INPUT.states[0], STATUS_INPUT.states[2]],
  };
  const options = { line: "#23456700", washScale: 0, checkWidth: 0 };
  const source = _getSource(options);
  const theme = makeResolvedVideoThemeFromSource(source);
  const { processing } = getStatusProgressFromFrame({
    input,
    frame: 114,
    motion: makeVideoMotionFromTokens(theme.semantic.motion),
  });
  assert.ok(processing > 0);
  const { report, ids } = _getRoughIds("status-cycle", input, source);
  assert.equal(report.ok, false);
  assert.deepEqual(ids, [
    "displayCopy.runStatus",
    "displayCopy.sampleTask",
    "progress",
  ]);
  const markup = renderInterface(
    "status-cycle",
    input,
    _getSource({ ...options, font: "arial" }),
    114,
  );
  assert.ok(markup.includes(`opacity="${processing}" data-rough-shape="2"`));
});

test("a zero-width completion outline with no fill or check is absent", () => {
  const { report, ids } = _getRoughIds(
    "stagger-cards",
    CARD_INPUT,
    _getSource({ wash: 0, hairline: 0 }),
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(ids, []);
});

test("an enabled zero-width card check adds no rough paint", () => {
  const { report, ids } = _getRoughIds(
    "stagger-cards",
    { ...CARD_INPUT, showChecks: true },
    _getSource({ wash: 0, hairline: 0, checkWidth: 0 }),
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(ids, []);
});
