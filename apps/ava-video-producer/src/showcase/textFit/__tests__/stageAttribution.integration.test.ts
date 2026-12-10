/**
 * Integration tests verifying per-field and per-role attribution for
 * multi-field stage scenes (graph edges, media callouts, metric subfields and
 * race counters).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { makePairShot } from "../../../__tests__/stage-preflight-follows-scene-layout.fixtures";
import { getStoryboardTextFitReport } from "../getStoryboardTextFitReport";
import { makeMixedStoryboardPlan } from "./filmTextFit.fixtures";
import { makeChoiceTestTheme } from "./filmTextFit.themeFixtures";
import "../../../../tests/helpers/registerRemotionTestHooks";
import type { Storyboard } from "../../../storyboard/schema/schema";

// Loaded after the hooks register, as the themed stage tests load it.
const { makeStageThemeSnapshot } =
  await import("../../../scenes/layout/__tests__/themedStageTestHelpers");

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
