/**
 * Integration tests verifying per-field and per-role attribution for stage
 * scenes: graph edges, media callouts, metric subfields, race counters,
 * tilted-window headlines, stock shot headings and bar comparison heroes.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makePairShot } from "../../../__tests__/stage-preflight-follows-scene-layout/stage-preflight-follows-scene-layout.fixtures";
import { getStoryboardTextFitReport } from "../getStoryboardTextFitReport";
import { makeMixedStoryboardPlan } from "./filmTextFit.fixtures";
import { makeChoiceTestTheme } from "./filmTextFit.themeFixtures";
import "../../../../tests/helpers/registerRemotionTestHooks";
import type { Storyboard } from "../../../storyboard/schema/schema";

// Loaded after the hooks register, as the themed stage tests load it.
const { makeStageThemeSnapshot } =
  await import("../../../__tests__/themedStageTestHelpers");
const { storyboardStructureSchema } =
  await import("../../../storyboard/schema/schema");

function _makePlanWithShot(shot: Storyboard["shots"][number]): Storyboard {
  const base = makeMixedStoryboardPlan();
  return {
    ...base,
    id: `stage-attribution-${shot.scene}`,
    captions: false,
    narration: [],
    shots: [shot],
  };
}

function _parsePlanWithShot(
  shot: Readonly<Record<string, unknown>>,
): Storyboard {
  return storyboardStructureSchema.parse({
    ...makeMixedStoryboardPlan(),
    id: "stage-attribution-moved",
    captions: false,
    narration: [],
    shots: [shot],
  });
}

const STOCK_SHOT = {
  id: "stock-1",
  scene: "stock",
  durationInFrames: 90,
  transitionInFrames: 0,
};

test("graph edge labels attribute failures to edges.0.label and text.stage.sceneBody", () => {
  const edgeLabel = "Unsupported \u2603 edge";
  const plan = _makePlanWithShot({
    id: "shot-graph",
    scene: "graph",
    durationInFrames: 120,
    transitionInFrames: 0,
    props: {
      nodes: [
        { id: "a", label: "Source", x: 0.25, y: 0.5 },
        { id: "b", label: "Target", x: 0.75, y: 0.5 },
      ],
      edges: [{ id: "e1", from: "a", to: "b", label: edgeLabel }],
    },
  });
  const report = getStoryboardTextFitReport({
    plan,
    theme: makeChoiceTestTheme(11),
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].field, "shots.0.props.edges.0.label");
  assert.equal(report.issues[0].slotId, "graph.edge.0");
  assert.equal(report.issues[0].tokenPath, "text.stage.sceneBody");
  assert.equal(report.issues[0].offendingText, edgeLabel);
});

test("media callouts attribute failures to callouts.0.label and text.stage.caption", () => {
  const calloutLabel = "UnwrappableMediaCalloutPillLabelThatCannotFitInWidth";
  const plan = _makePlanWithShot({
    id: "shot-media",
    scene: "media",
    durationInFrames: 120,
    transitionInFrames: 0,
    props: {
      kind: "image",
      src: "assets/frame.png",
      title: "Product Overview",
      callouts: [
        {
          id: "c1",
          label: calloutLabel,
          x: 0.2,
          y: 0.2,
          width: 0.3,
          height: 0.3,
          startFrame: 10,
          endFrame: 90,
        },
      ],
    },
  });
  const report = getStoryboardTextFitReport({
    plan,
    theme: makeChoiceTestTheme(11),
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].field, "shots.0.props.callouts.0.label");
  assert.equal(report.issues[0].slotId, "media.callout.c1");
  assert.equal(report.issues[0].tokenPath, "text.stage.caption");
  assert.equal(report.issues[0].offendingText, calloutLabel);
});

test("metric labels attribute label overflow to props.label and text.stage.caption", () => {
  const labelText = "UnwrappableMetricLabelWord".repeat(4);
  const plan = _makePlanWithShot({
    id: "shot-metric",
    scene: "metric",
    durationInFrames: 120,
    transitionInFrames: 0,
    props: {
      label: labelText,
      value: 42,
    },
  });
  const report = getStoryboardTextFitReport({
    plan,
    theme: makeChoiceTestTheme(11),
  });
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].field, "shots.0.props.label");
  assert.equal(report.issues[0].slotId, "metric.label");
  assert.equal(report.issues[0].tokenPath, "text.stage.caption");
  assert.equal(report.issues[0].offendingText, labelText);
});

function _getCounterIssues(
  report: ReturnType<typeof getStoryboardTextFitReport>,
): ReturnType<typeof getStoryboardTextFitReport>["issues"] {
  return report.issues.filter((issue) => {
    return issue.slotId.startsWith("tilted-window.pair.");
  });
}

test("a race counter no size fits is refused at pair.0.counter under a curated theme", () => {
  const report = getStoryboardTextFitReport({
    plan: _makePlanWithShot(makePairShot({ to: 1e20, precision: 3 })),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  const counterIssues = _getCounterIssues(report);
  assert.deepEqual(
    counterIssues.map((issue) => {
      return [issue.field, issue.slotId, issue.tokenPath, issue.reason];
    }),
    [
      [
        "shots.0.props.pair.0.counter",
        "tilted-window.pair.0",
        "text.stage.windowHeadline",
        "stage-fit",
      ],
    ],
  );
  assert.match(
    counterIssues[0].message,
    /^Counter cannot fit legibly in its window/,
  );
});

test("Classic reports no counter issue for a race counter no size fits", () => {
  const report = getStoryboardTextFitReport({
    plan: _makePlanWithShot(makePairShot({ to: 1e20, precision: 3 })),
  });
  assert.deepEqual(_getCounterIssues(report), []);
});

test("a fitting race counter reports no counter issue under Classic or a curated theme", () => {
  const plan = _makePlanWithShot(makePairShot({ to: 10 }));
  [undefined, makeStageThemeSnapshot({ fontId: "inter" })].forEach((theme) => {
    assert.deepEqual(
      _getCounterIssues(getStoryboardTextFitReport({ plan, theme })),
      [],
    );
  });
});

test("the report refuses a tilted-window headline wider than HEADLINE_BOX at headlines.0.lines", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      id: "win-1",
      scene: "tilted-window",
      durationInFrames: 90,
      transitionInFrames: 0,
      props: {
        windows: [{ kind: "image", src: "media/example.png" }],
        headlines: [
          { atFrame: 0, lines: ["SupercalifragilisticexpialidociousToken"] },
        ],
      },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  const issue = report.issues.find(
    propEq("field", "shots.0.props.headlines.0.lines"),
  );
  assert.equal(issue?.slotId, "tilted-window.headline.0");
});

test("the report accepts a fitting stock shot heading", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      ...STOCK_SHOT,
      props: { preset: "word-reveal", title: "Overview" },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  assert.equal(
    report.issues.some(propEq("field", "shots.0.props.title")),
    false,
  );
});

test("the report refuses an overflowing stock shot heading at props.title", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      ...STOCK_SHOT,
      props: { preset: "word-reveal", title: "W".repeat(70) },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter" }),
  });
  const issue = report.issues.find(propEq("field", "shots.0.props.title"));
  assert.equal(issue?.slotId, "heading");
});

test("the report refuses multiline hero copy under a tight heroFigure lineHeight at panels.0.value", () => {
  const report = getStoryboardTextFitReport({
    plan: _parsePlanWithShot({
      id: "bar-1",
      scene: "bar-comparison",
      durationInFrames: 90,
      transitionInFrames: 0,
      props: {
        panels: [
          {
            value: 12345,
            unit: " ms avg",
            rows: [{ label: "Alpha", value: 42 }],
          },
        ],
      },
    }),
    theme: makeStageThemeSnapshot({ fontId: "inter", heroLineHeight: 1 }),
  });
  const issue = report.issues.find(
    propEq("field", "shots.0.props.panels.0.value"),
  );
  assert.equal(issue?.slotId, "bar-comparison.panel.0");
});
