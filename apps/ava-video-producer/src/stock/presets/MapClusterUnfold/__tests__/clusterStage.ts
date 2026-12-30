import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { MapClusterUnfold } from "../MapClusterUnfold";
import { DEFAULT_INPUT, fixtures } from "../MapClusterUnfold.fixtures";
import { inputSchema, type Input } from "../MapClusterUnfold.schema";

/** Draws the preset under every theme its tests use. */
export const clusterStage = makeCardStage<Input>({
  presetId: "map-cluster-unfold",
  Preset: MapClusterUnfold,
  inputSchema,
  typeSteps: ["3xs", "xs"],
});

const [A, B, C, D] = DEFAULT_INPUT.points;
const [WEST, EAST] = DEFAULT_INPUT.clusters;
const LABELS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** Inputs by what each one shows. */
export const CLUSTER_INPUTS = {
  default: DEFAULT_INPUT,
  /** Three points of one group, without names. */
  minimum: fixtures[1].input,
  /** Eight points in one place, which is the middle of their group too. */
  dense: fixtures[2].input,
  /** B belongs to the east, and no IDs are shown. */
  changed: fixtures[3].input,
  /** Two groups with one middle: one ring on the map, two in the list. */
  sharedCenter: {
    ...DEFAULT_INPUT,
    clusters: [
      { ...WEST, x: 50, y: 46 },
      { ...EAST, x: 50, y: 46 },
    ],
  },
  /** A group of one point. */
  single: {
    ...DEFAULT_INPUT,
    points: [A, B, { ...C, clusterId: "west" }, D],
  },
  /** A and B share a place and a group, C shares their place only. */
  sharedPlace: {
    ...DEFAULT_INPUT,
    points: [A, { ...B, x: A.x, y: A.y }, { ...C, x: A.x, y: A.y }, D],
  },
  /** Eight points and three groups, all closer together than their marks. */
  close: {
    ...DEFAULT_INPUT,
    points: LABELS.map((label, index) => {
      return {
        id: label.toLowerCase(),
        label: `Point ${label}`,
        x: 40 + (index % 3) * 2,
        y: 40 + Math.floor(index / 3) * 2.5,
        clusterId: ["west", "east", "south"][index % 3],
      };
    }),
    clusters: [
      { ...WEST, x: 50, y: 50 },
      { ...EAST, x: 52, y: 50 },
      { id: "south", label: "South cluster", x: 51, y: 53 },
    ],
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const CLUSTER_INPUT_NAMES = Object.keys(CLUSTER_INPUTS) as ReadonlyArray<
  keyof typeof CLUSTER_INPUTS
>;
