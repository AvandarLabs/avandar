/*
 * Shots for `stage-preflight-follows-scene-layout`: a fitting and a failing
 * input for each stage text fit the report shares with a scene, except the
 * graph and flowchart node box, with the report field an issue for it names
 * and the stage theme the row runs under.
 */
import type { BarComparisonPanel } from "../../scenes/scenes.types";
import type { Shot } from "../../storyboard/schema/schema";
import type { ThemeSourceOptions } from "../themedStageTestHelpers";

type MediaProps = Extract<Shot, { scene: "media" }>["props"];

/** One row of `AGREEMENT_ROWS`: a shared fit's fitting and failing input. */
export type AgreementRow = Readonly<{
  /** The shared fit, as it reads in a test name. */
  fit: string;
  /** The report field an issue for this fit names. */
  field: string;
  /** Stage role overrides for both the report and the render. */
  theme: ThemeSourceOptions;
  fitting: Shot;
  failing: Shot;
}>;

const SHOT = { id: "shot-1", durationInFrames: 90, transitionInFrames: 0 };

const INTER: ThemeSourceOptions = { fontId: "inter" };

/** Figtree lacks U+2603, so the glyph-only checks fail on it. */
const FIGTREE: ThemeSourceOptions = { fontId: "figtreeStudio" };

function _makeMediaShot(
  props: Readonly<Pick<MediaProps, "title" | "kicker" | "callouts">>,
): Shot {
  return {
    ...SHOT,
    scene: "media",
    props: { kind: "image", src: "assets/frame.png", ...props },
  };
}

function _makeCallout(
  label: string,
): NonNullable<MediaProps["callouts"]>[number] {
  return {
    id: "c1",
    label,
    x: 0.2,
    y: 0.2,
    width: 0.3,
    height: 0.3,
    startFrame: 10,
    endFrame: 90,
  };
}

/** Two panels, so the first panel's hero fits into half the width. */
function _makeBarShot(
  hero: Readonly<Pick<BarComparisonPanel, "value" | "precision" | "unit">>,
): Shot {
  const rows = [{ label: "Alpha", value: 42 }];
  return {
    ...SHOT,
    scene: "bar-comparison",
    props: {
      panels: [
        { ...hero, rows },
        { value: 7, rows },
      ],
    },
  };
}

function _makeGraphShot(label: string): Shot {
  return {
    ...SHOT,
    scene: "graph",
    props: {
      nodes: [
        { id: "a", label: "Source", x: 0.25, y: 0.5 },
        { id: "b", label: "Target", x: 0.75, y: 0.5 },
      ],
      edges: [{ id: "e1", from: "a", to: "b", label }],
    },
  };
}

/** A single tilted window with one one-line headline, for headline cases. */
export function makeWindowShot(line: string): Shot {
  return {
    ...SHOT,
    scene: "tilted-window",
    props: {
      windows: [{ kind: "image", src: "media/a.png" }],
      headlines: [{ atFrame: 0, lines: [line] }],
    },
  };
}

/**
 * Every shared stage fit the scene refuses by throwing, except the graph and
 * flowchart node box (`GraphLayout.graphNodeRect`), which has no row. The race
 * counter is not here either: its scene draws a counter that cannot fit at its
 * smallest size.
 */
export const AGREEMENT_ROWS: readonly AgreementRow[] = [
  {
    fit: "scene heading",
    field: "shots.0.props.title",
    theme: INTER,
    fitting: {
      ...SHOT,
      scene: "typography",
      props: { title: "Overview", lines: ["Hello world"] },
    },
    failing: {
      ...SHOT,
      scene: "typography",
      props: { title: "W".repeat(70), lines: ["Hello world"] },
    },
  },
  {
    fit: "bar comparison hero",
    field: "shots.0.props.panels.0.value",
    theme: INTER,
    fitting: _makeBarShot({ value: 42 }),
    failing: _makeBarShot({ value: 1e15, precision: 6, unit: "W".repeat(12) }),
  },
  {
    fit: "typography display line",
    field: "shots.0.props.lines",
    theme: INTER,
    fitting: {
      ...SHOT,
      scene: "typography",
      props: { lines: ["Hello world"] },
    },
    failing: {
      ...SHOT,
      scene: "typography",
      props: { lines: ["W".repeat(120)] },
    },
  },
  {
    fit: "typography caption line",
    field: "shots.0.props.lines",
    theme: INTER,
    fitting: {
      ...SHOT,
      scene: "typography",
      props: { lines: ["A short caption"], size: "caption" },
    },
    failing: {
      ...SHOT,
      scene: "typography",
      props: { lines: ["W".repeat(120)], size: "caption" },
    },
  },
  {
    fit: "media title",
    field: "shots.0.props.title",
    theme: INTER,
    fitting: _makeMediaShot({ title: "Product Overview" }),
    failing: _makeMediaShot({ title: "W".repeat(60) }),
  },
  {
    fit: "media kicker",
    field: "shots.0.props.kicker",
    theme: INTER,
    fitting: _makeMediaShot({ kicker: "Weekly review" }),
    failing: _makeMediaShot({ kicker: "W".repeat(60) }),
  },
  {
    fit: "media callout",
    field: "shots.0.props.callouts.0.label",
    theme: INTER,
    fitting: _makeMediaShot({ callouts: [_makeCallout("Filter applied")] }),
    failing: _makeMediaShot({ callouts: [_makeCallout("W".repeat(40))] }),
  },
  {
    fit: "window headline",
    field: "shots.0.props.headlines.0.lines",
    theme: INTER,
    fitting: makeWindowShot("Ship faster"),
    failing: makeWindowShot("W".repeat(40)),
  },
  {
    fit: "metric value",
    field: "shots.0.props.value",
    theme: INTER,
    fitting: {
      ...SHOT,
      scene: "metric",
      props: { label: "Throughput", value: 120, unit: "ops/s" },
    },
    failing: {
      ...SHOT,
      scene: "metric",
      props: {
        label: "Throughput",
        value: 1e20,
        precision: 6,
        unit: "W".repeat(24),
      },
    },
  },
  {
    fit: "metric label",
    field: "shots.0.props.label",
    theme: INTER,
    fitting: {
      ...SHOT,
      scene: "metric",
      props: { label: "Throughput", value: 120 },
    },
    failing: {
      ...SHOT,
      scene: "metric",
      props: { label: "W".repeat(60), value: 120 },
    },
  },
  {
    fit: "metric detail",
    field: "shots.0.props.detail",
    theme: INTER,
    fitting: {
      ...SHOT,
      scene: "metric",
      props: {
        label: "Throughput",
        value: 120,
        detail: "Sustained steady state",
      },
    },
    failing: {
      ...SHOT,
      scene: "metric",
      props: { label: "Throughput", value: 120, detail: "W".repeat(90) },
    },
  },
  {
    fit: "brand lockup wordmark",
    field: "shots.0.props.wordmark",
    theme: FIGTREE,
    fitting: {
      ...SHOT,
      scene: "brand-lockup",
      props: {
        logo: { src: "avandar/logo.png", aspectRatio: 1 },
        wordmark: "Avandar",
      },
    },
    failing: {
      ...SHOT,
      scene: "brand-lockup",
      props: {
        logo: { src: "avandar/logo.png", aspectRatio: 1 },
        wordmark: "Avandar ☃",
      },
    },
  },
  {
    fit: "graph edge label",
    field: "shots.0.props.edges.0.label",
    theme: FIGTREE,
    fitting: _makeGraphShot("feeds"),
    failing: _makeGraphShot("Unsupported ☃ edge"),
  },
];

/** The report field of the left race counter. */
export const COUNTER_FIELD = "shots.0.props.pair.0.counter";

/** A race pair whose left counter runs to `leftCounter`, for counter cases. */
export function makePairShot(
  leftCounter: Readonly<{ to: number; precision?: number }>,
): Shot {
  const window = { kind: "image", src: "media/a.png" } as const;
  return {
    ...SHOT,
    scene: "tilted-window",
    props: {
      layout: "pair",
      pair: [
        {
          label: "Left",
          window,
          counter: { from: 0, startFrame: 0, endFrame: 30, ...leftCounter },
        },
        {
          label: "Right",
          window,
          counter: { from: 0, to: 20, startFrame: 0, endFrame: 30 },
        },
      ],
    },
  };
}
