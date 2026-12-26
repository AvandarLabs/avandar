import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { TravelTimeNetworkFrontier } from "../TravelTimeNetworkFrontier";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../TravelTimeNetworkFrontier.fixtures";
import { inputSchema, type Input } from "../TravelTimeNetworkFrontier.schema";

/** Draws the preset under every theme its tests use. */
export const networkStage = makeCardStage<Input>({
  presetId: "travel-time-network-frontier",
  Preset: TravelTimeNetworkFrontier,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

function _withRoadFromAToC(minutes: number): Input {
  const road = { id: "ac", fromId: "a", toId: "c", minutes };
  return { ...DEFAULT_INPUT, roads: [...DEFAULT_INPUT.roads, road] };
}

/** Every kind of network the rules of the preset are checked with. */
export const NETWORK_INPUTS = {
  default: DEFAULT_INPUT,
  /** All stops are reached, without any time shown. */
  changed: CHANGED_INPUT,
  /** C is reached at exactly the budget, its own road is not complete. */
  equality: _withRoadFromAToC(4),
  /** The road to C is entered from both of its ends. */
  twoFronts: _withRoadFromAToC(2),
  /** The same road, with time enough for both ends to meet. */
  closing: { ..._withRoadFromAToC(2), budgetMinutes: 8 },
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  /** Two stops on one place, so that a road has no length. */
  onePlace: {
    ...DEFAULT_INPUT,
    nodes: DEFAULT_INPUT.nodes.map((node) => {
      return node.id === "b" ? { ...node, x: 45, y: 30 } : node;
    }),
  },
  /** Stops at the edges, and too little time to leave the start far behind. */
  edges: {
    nodes: [
      { id: "o", label: "Start", x: 5, y: 5 },
      { id: "a", label: "Far corner", x: 95, y: 95 },
      { id: "b", label: "Lower corner", x: 5, y: 95 },
      { id: "c", label: "Upper corner", x: 95, y: 5 },
    ],
    roads: [
      { id: "ob", fromId: "b", toId: "o", minutes: 20 },
      { id: "oc", fromId: "o", toId: "c", minutes: 20 },
      { id: "ba", fromId: "b", toId: "a", minutes: 20 },
      { id: "ca", fromId: "a", toId: "c", minutes: 20 },
      { id: "oa", fromId: "o", toId: "a", minutes: 20 },
      { id: "bc", fromId: "b", toId: "c", minutes: 20 },
    ],
    originId: "o",
    budgetMinutes: 1,
    modeLabel: "Edges",
    showCosts: true,
  },
} satisfies Record<string, Input>;

/** The names of the inputs, as the keys they are. */
export const NETWORK_INPUT_NAMES = Object.keys(NETWORK_INPUTS) as Array<
  keyof typeof NETWORK_INPUTS
>;
