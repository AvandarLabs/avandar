/*
 * Accept and reject cases shared by the schema accept-set test: every shipped
 * stock request example, storyboard and continuity shot, and the invalid
 * requests, shots and beats each schema must refuse, with the issue path each
 * refusal is reported at or under.
 */
import fs from "node:fs";
import { prop, propEq, setValue, type UnknownObject } from "@avandar/utils";
import { DECISION_FORK_DENSE_INPUT } from "../stock/presets/DecisionFork/DecisionFork.fixtures";
import { stockContracts } from "../stock/registry/stockContracts";

/** A case a schema must refuse, with the path its issue is at or under. */
export type RejectedSchemaCase = {
  name: string;
  input: unknown;
  path: string;
  message?: string;
};

/** One stock request built from a shipped preset example. */
export type ShippedStockRequest = { preset: string; input?: unknown };

/** A shipped storyboard file and its raw JSON. */
export type ShippedStoryboard = { file: string; raw: StoryboardJson };

type StoryboardShotJson = {
  scene: string;
  props: Record<string, unknown> & { beats?: Array<{ id: string }> };
};

/** Raw storyboard JSON. A storyboard has at least one shot. */
type StoryboardJson = { shots: [StoryboardShotJson, ...StoryboardShotJson[]] };

type ContractExamples = Readonly<{
  fixtures: ReadonlyArray<Readonly<{ input: unknown }>>;
  bindingExamples: ReadonlyArray<Readonly<{ input: unknown }>>;
}>;

const CONTRACT_EXAMPLES: ReadonlyArray<readonly [string, ContractExamples]> =
  Object.entries(stockContracts);
const STORYBOARD_ROOT = new URL("../../storyboards/", import.meta.url);
const OCCLUSION_WIPE = "explainers/study-occlusion-wipe.json";
const CONTROLS_AND_MEANING = "explainers/study-controls-and-meaning.json";

function _readStoryboard(file: string): StoryboardJson {
  return JSON.parse(fs.readFileSync(new URL(file, STORYBOARD_ROOT), "utf8"));
}

function _makePlan(shots: readonly unknown[]): Record<string, unknown> {
  return {
    version: 1,
    id: "schema-sets",
    title: "Schema sets",
    description: "Accept and reject sets of the storyboard schema",
    sourceNotes: ["Fictional demonstration data"],
    purpose: "standalone",
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 1280, height: 800 },
    shots,
  };
}

function _makeStockShot(props: Readonly<Record<string, unknown>>): unknown {
  return { id: "motion", scene: "stock", durationInFrames: 180, props };
}

function _getFirstBeatId(storyboard: Readonly<StoryboardJson>): string {
  return storyboard.shots[0].props.beats?.[0]?.id ?? "";
}

/** Every preset default, declared fixture and binding example, as requests. */
export function listShippedStockRequests(): ShippedStockRequest[] {
  return CONTRACT_EXAMPLES.flatMap(([preset, contract]) => {
    return [
      { preset },
      ...contract.fixtures.map((fixture) => {
        return { preset, input: fixture.input };
      }),
      ...contract.bindingExamples.map((example) => {
        return { preset, input: example.input };
      }),
    ];
  });
}

/** A request with an explicit version and both palette colours. */
export const PALETTE_STOCK_REQUEST = {
  /** The stock preset the request renders. */
  preset: "decision-fork",
  /** The explicit input schema version. */
  schemaVersion: 1,
  /** The palette accent colour, in mixed-case hex. */
  accent: "#12abEF",
  /** The palette background colour. */
  background: "#000000",
} as const;

/** Requests the envelope or the preset's contract must refuse. */
export const REJECTED_STOCK_REQUESTS: readonly RejectedSchemaCase[] = [
  {
    name: "unknown preset",
    input: { preset: "no-such-preset" },
    path: "preset",
  },
  {
    name: "unknown envelope field",
    input: { preset: "decision-fork", unknownField: true },
    path: "",
  },
  {
    name: "schema version 2",
    input: { preset: "decision-fork", schemaVersion: 2 },
    path: "schemaVersion",
  },
  {
    name: "three-digit accent",
    input: { preset: "decision-fork", accent: "#fff" },
    path: "accent",
  },
  {
    name: "url background",
    input: { preset: "decision-fork", background: "url(https://example.com)" },
    path: "background",
  },
  {
    name: "null input",
    input: { preset: "decision-fork", input: null },
    path: "input",
  },
  {
    name: "text input",
    input: { preset: "decision-fork", input: "text" },
    path: "input",
  },
  {
    name: "empty input",
    input: { preset: "decision-fork", input: {} },
    path: "input",
  },
  {
    name: "extra input field",
    input: {
      preset: "decision-fork",
      input: { ...DECISION_FORK_DENSE_INPUT, extra: true },
    },
    path: "input",
  },
  {
    name: "selected branch that does not exist",
    input: {
      preset: "decision-fork",
      input: { ...DECISION_FORK_DENSE_INPUT, selectedBranchId: "missing" },
    },
    path: "input",
  },
  {
    name: "another preset's input",
    input: { preset: "network-graph", input: DECISION_FORK_DENSE_INPUT },
    path: "input",
  },
];

/** Every storyboard under `storyboards/`, `explainers/` and `vocabulary/`. */
export function listShippedStoryboards(): ShippedStoryboard[] {
  return ["", "explainers/", "vocabulary/"].flatMap((folder) => {
    return fs
      .readdirSync(new URL(folder, STORYBOARD_ROOT))
      .filter((name) => {
        return name.endsWith(".json");
      })
      .sort()
      .map((name) => {
        const file = `${folder}${name}`;
        return { file, raw: _readStoryboard(file) };
      });
  });
}

/** The props of every continuity shot in the shipped storyboards. */
export function listShippedContinuityProps(): unknown[] {
  return listShippedStoryboards().flatMap(({ raw }) => {
    return raw.shots.filter(propEq("scene", "continuity")).map(prop("props"));
  });
}

/**
 * A storyboard plan with one stock shot that has a heading and an explicit
 * input, which the storyboard schema must accept.
 */
export const ACCEPTED_STOCK_SHOT_PLAN: Record<string, unknown> = _makePlan([
  _makeStockShot({
    preset: "decision-fork",
    title: "Routes",
    kicker: "One choice",
    input: DECISION_FORK_DENSE_INPUT,
  }),
]);

function _listRejectedStockShotPlans(): RejectedSchemaCase[] {
  return [
    {
      name: "stock shot with an invalid input field",
      input: _makePlan([
        _makeStockShot({
          preset: "decision-fork",
          input: { ...DECISION_FORK_DENSE_INPUT, prompt: "" },
        }),
      ]),
      path: "shots.0.props.input.prompt",
    },
    {
      name: "stock shot with an unknown preset",
      input: _makePlan([_makeStockShot({ preset: "no-such-preset" })]),
      path: "shots.0.props.preset",
    },
    {
      name: "stock shot with an extra props key",
      input: _makePlan([
        _makeStockShot({ preset: "decision-fork", customData: [] }),
      ]),
      path: "shots.0.props",
    },
    {
      name: "stock shot with a three-digit accent",
      input: _makePlan([
        _makeStockShot({ preset: "decision-fork", accent: "#fff" }),
      ]),
      path: "shots.0.props.accent",
    },
    {
      name: "stock shot with schema version 2",
      input: _makePlan([
        _makeStockShot({ preset: "decision-fork", schemaVersion: 2 }),
      ]),
      path: "shots.0.props.schemaVersion",
    },
  ];
}

function _listRejectedContinuityInputPlans(): RejectedSchemaCase[] {
  const occlusion: UnknownObject = _readStoryboard(OCCLUSION_WIPE);
  const controls: UnknownObject = _readStoryboard(CONTROLS_AND_MEANING);
  const promptPath = "shots.0.props.beats.1.content.request.input.prompt";
  const joinTypePath =
    "shots.0.props.beats.0.content.diagrams.0.request.input.joinType";
  return [
    {
      name: "continuity stock beat with an invalid input field",
      input: setValue(occlusion, promptPath, ""),
      path: promptPath,
    },
    {
      name: "continuity composite diagram with an invalid input field",
      input: setValue(controls, joinTypePath, 123),
      path: joinTypePath,
    },
  ];
}

function _listRejectedContinuityShotPlans(): RejectedSchemaCase[] {
  const occlusion = _readStoryboard(OCCLUSION_WIPE);
  const occlusionJson: UnknownObject = occlusion;
  return [
    {
      name: "continuity shot with duplicate beat ids",
      input: setValue(
        occlusionJson,
        "shots.0.props.beats.1.id",
        _getFirstBeatId(occlusion),
      ),
      path: "shots.0.props",
      message: "Beat IDs must be unique",
    },
    {
      name: "continuity shot that authors an accent",
      input: setValue(occlusionJson, "shots.0.props.accent", "#ff0000"),
      path: "shots.0.props.accent",
    },
  ];
}

/** Stock, continuity and title shots the storyboard schema must refuse. */
export function listRejectedStoryboards(): RejectedSchemaCase[] {
  return [
    ..._listRejectedStockShotPlans(),
    ..._listRejectedContinuityInputPlans(),
    ..._listRejectedContinuityShotPlans(),
    {
      name: "title shot whose name exceeds 48 characters",
      input: _makePlan([
        {
          id: "title",
          scene: "title",
          durationInFrames: 66,
          props: { name: "N".repeat(49), kicker: "Kicker" },
        },
      ]),
      path: "shots.0.props.name",
    },
  ];
}

/** Continuity props the continuity schema must refuse on its own. */
export function listRejectedContinuityProps(): RejectedSchemaCase[] {
  const occlusion = _readStoryboard(OCCLUSION_WIPE);
  const occlusionProps: UnknownObject = occlusion.shots[0].props;
  const controlsProps: UnknownObject =
    _readStoryboard(CONTROLS_AND_MEANING).shots[0].props;
  return [
    {
      name: "stock beat with an invalid input field",
      input: setValue(
        occlusionProps,
        "beats.1.content.request.input.prompt",
        "",
      ),
      path: "beats.1.content.request.input",
    },
    {
      name: "composite diagram with an invalid input field",
      input: setValue(
        controlsProps,
        "beats.0.content.diagrams.0.request.input.joinType",
        123,
      ),
      path: "beats.0.content.diagrams.0.request.input",
    },
    {
      name: "duplicate beat ids",
      input: setValue(occlusionProps, "beats.1.id", _getFirstBeatId(occlusion)),
      path: "",
      message: "Beat IDs must be unique",
    },
    {
      name: "an authored accent",
      input: { ...occlusionProps, accent: "#ff0000" },
      path: "accent",
    },
  ];
}
