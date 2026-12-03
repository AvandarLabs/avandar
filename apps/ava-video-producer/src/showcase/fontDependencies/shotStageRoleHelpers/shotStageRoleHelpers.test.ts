/**
 * Unit tests for exact conditional stage role selection across storyboard
 * scenes, matching rendered scene components.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getStaticStageRolesFromShot } from "./shotStageRoleHelpers";
import type { Shot } from "../../../storyboard/schema/schema";

const BASE_TIMING = {
  id: "shot-1",
  durationInFrames: 90,
  transitionInFrames: 0,
};

const WINDOW_SOURCE = { kind: "image" as const, src: "captures/frame.png" };

const RACE_COLUMN = {
  label: "Left",
  window: WINDOW_SOURCE,
  counter: { to: 100, startFrame: 0, endFrame: 60 },
};

test("media shot with no title, kicker, or callouts emits no roles", () => {
  const shot: Extract<Shot, { scene: "media" }> = {
    ...BASE_TIMING,
    scene: "media",
    props: { kind: "image", src: "captures/frame.png" },
  };
  assert.deepEqual(getStaticStageRolesFromShot(shot), []);
});

test("media shot emits cardTitle and caption without sceneHeading or sceneBody", () => {
  const shot: Extract<Shot, { scene: "media" }> = {
    ...BASE_TIMING,
    scene: "media",
    props: {
      kind: "image",
      src: "captures/frame.png",
      title: "Preview",
      kicker: "Kicker",
      callouts: [
        {
          id: "c1",
          label: "Point",
          x: 0.1,
          y: 0.1,
          width: 0.2,
          height: 0.2,
          startFrame: 0,
          endFrame: 60,
        },
      ],
    },
  };
  assert.deepEqual(getStaticStageRolesFromShot(shot), ["cardTitle", "caption"]);
});

test("brand-lockup maps cta.badge to sceneBody and cta.url to badge", () => {
  const badgeOnly: Extract<Shot, { scene: "brand-lockup" }> = {
    ...BASE_TIMING,
    scene: "brand-lockup",
    props: { logo: { src: "logo.png" }, cta: { atFrame: 10, badge: "Beta" } },
  };
  const urlOnly: Extract<Shot, { scene: "brand-lockup" }> = {
    ...BASE_TIMING,
    scene: "brand-lockup",
    props: {
      logo: { src: "logo.png" },
      cta: { atFrame: 10, url: "avandar.dev" },
    },
  };
  assert.deepEqual(getStaticStageRolesFromShot(badgeOnly), ["sceneBody"]);
  assert.deepEqual(getStaticStageRolesFromShot(urlOnly), ["badge"]);
});

test("tilted-window gates pair headline on pair layout and sceneBody on stat", () => {
  const singleWithBadge: Extract<Shot, { scene: "tilted-window" }> = {
    ...BASE_TIMING,
    scene: "tilted-window",
    props: { layout: "single", badge: "Ignored" },
  };
  const pairWithoutStat: Extract<Shot, { scene: "tilted-window" }> = {
    ...BASE_TIMING,
    scene: "tilted-window",
    props: { layout: "pair", pair: [RACE_COLUMN, RACE_COLUMN] },
  };
  const pairWithStat: Extract<Shot, { scene: "tilted-window" }> = {
    ...BASE_TIMING,
    scene: "tilted-window",
    props: {
      layout: "pair",
      pair: [RACE_COLUMN, { ...RACE_COLUMN, stat: "2.4x faster" }],
    },
  };
  assert.deepEqual(getStaticStageRolesFromShot(singleWithBadge), []);
  assert.deepEqual(getStaticStageRolesFromShot(pairWithoutStat), [
    "windowHeadline",
  ]);
  assert.deepEqual(getStaticStageRolesFromShot(pairWithStat), [
    "windowHeadline",
    "sceneBody",
  ]);
});

test("graph emits sceneBody only when an edge carries a label", () => {
  const nodes = [{ id: "a", label: "A", x: 0.2, y: 0.5 }];
  const plainGraph: Extract<Shot, { scene: "graph" }> = {
    ...BASE_TIMING,
    scene: "graph",
    props: { nodes, edges: [{ id: "e1", from: "a", to: "a" }] },
  };
  const labeledGraph: Extract<Shot, { scene: "graph" }> = {
    ...BASE_TIMING,
    scene: "graph",
    props: {
      nodes,
      edges: [{ id: "e1", from: "a", to: "a", label: "Calls" }],
    },
  };
  assert.deepEqual(getStaticStageRolesFromShot(plainGraph), ["cardTitle"]);
  assert.deepEqual(getStaticStageRolesFromShot(labeledGraph), [
    "cardTitle",
    "sceneBody",
  ]);
});

test("flowchart emits sceneBody only when a connector carries a label", () => {
  const steps = [{ id: "s1", label: "One" }];
  const plainFlow: Extract<Shot, { scene: "flowchart" }> = {
    ...BASE_TIMING,
    scene: "flowchart",
    props: { steps, connectors: [{ from: "s1", to: "s1" }] },
  };
  const labeledFlow: Extract<Shot, { scene: "flowchart" }> = {
    ...BASE_TIMING,
    scene: "flowchart",
    props: { steps, connectors: [{ from: "s1", to: "s1", label: "Next" }] },
  };
  assert.deepEqual(getStaticStageRolesFromShot(plainFlow), ["cardTitle"]);
  assert.deepEqual(getStaticStageRolesFromShot(labeledFlow), [
    "cardTitle",
    "sceneBody",
  ]);
});

test("bar-comparison emits sceneBody only when footnote or panel caption is set", () => {
  const basePanel = { value: 10, rows: [{ label: "A", value: 10 }] };
  const plain: Extract<Shot, { scene: "bar-comparison" }> = {
    ...BASE_TIMING,
    scene: "bar-comparison",
    props: { panels: [basePanel] },
  };
  const withFootnote: Extract<Shot, { scene: "bar-comparison" }> = {
    ...BASE_TIMING,
    scene: "bar-comparison",
    props: { panels: [basePanel], footnote: "Fictional benchmark" },
  };
  const captioned: Extract<Shot, { scene: "bar-comparison" }> = {
    ...BASE_TIMING,
    scene: "bar-comparison",
    props: { panels: [{ ...basePanel, caption: "Seconds" }] },
  };
  assert.deepEqual(getStaticStageRolesFromShot(plain), [
    "barLabel",
    "heroFigure",
  ]);
  assert.deepEqual(getStaticStageRolesFromShot(withFootnote), [
    "barLabel",
    "heroFigure",
    "sceneBody",
  ]);
  assert.deepEqual(getStaticStageRolesFromShot(captioned), [
    "barLabel",
    "heroFigure",
    "sceneBody",
  ]);
});
